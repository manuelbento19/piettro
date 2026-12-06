use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use piettro_control::protocol::{ENV_ENDPOINT, ENV_SESSION, ENV_TOKEN};
use portable_pty::{Child, CommandBuilder, PtySize, native_pty_system};
use uuid::Uuid;

use crate::errors::{AppError, AppResult};
use crate::terminal::events::TerminalSink;
use crate::terminal::session::TerminalSession;
use crate::terminal::{SessionInfo, SessionKind, TerminalSpec};
use crate::utils::home_dir;

/// Owns all live terminal sessions.
#[derive(Clone, Default)]
pub struct TerminalManager {
    sessions: Arc<Mutex<HashMap<String, Arc<TerminalSession>>>>,
    env: Arc<Mutex<HashMap<String, String>>>,
    cli: Arc<Mutex<Option<PathBuf>>>,
    /// Serializes the "look up existing node session, otherwise spawn" sequence
    /// so a rapid re-attach cannot start a second PTY for the same node.
    start_lock: Arc<Mutex<()>>,
}

impl TerminalManager {
    pub fn new() -> Self {
        Self::default()
    }

    /// Set the environment shared by every session started from now on.
    pub fn set_control_env(&self, endpoint: &str, token: &str, cli: &Path) {
        if let Ok(mut env) = self.env.lock() {
            env.insert(ENV_ENDPOINT.into(), endpoint.into());
            env.insert(ENV_TOKEN.into(), token.into());
        }
        if let Ok(mut value) = self.cli.lock() {
            *value = Some(cli.to_path_buf());
        }
    }

    /// Spawn a new PTY session and begin streaming its output to `sink`.
    ///
    /// Starting a node that already has a live session is idempotent: the sink
    /// is attached to the existing session instead of spawning a duplicate.
    pub fn start(
        &self,
        spec: &TerminalSpec,
        sink: Arc<dyn TerminalSink>,
    ) -> AppResult<SessionInfo> {
        let _guard = self
            .start_lock
            .lock()
            .map_err(|_| spawn_err("start lock poisoned"))?;

        if let Some(node_id) = spec.node_id.as_deref()
            && let Some(session) = self.session_by_node(node_id)
        {
            session.attach(sink);
            return Ok(session.info.clone());
        }

        let (cwd, cols, rows) = spec.validated()?;
        let (program, args) = resolve_launch(spec)?;
        let cwd = match spec.kind {
            SessionKind::Agent => crate::terminal::role::prepare(
                &cwd,
                spec.role.as_ref(),
                spec.workspace_id.as_deref(),
            )?,
            SessionKind::Shell => cwd,
        };

        let pair = native_pty_system()
            .openpty(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(spawn_err)?;

        let id = Uuid::new_v4().to_string();

        let mut command = CommandBuilder::new(&program);
        command.cwd(&cwd);
        command.env(ENV_SESSION, &id);
        if let Some(home) = home_dir() {
            command.env("HOME", &home);
        }
        let shared_env = self.env.lock().map_err(spawn_err)?;
        for (key, value) in shared_env.iter() {
            command.env(key, value);
        }
        drop(shared_env);
        let cli = self.cli.lock().ok().and_then(|cli| cli.clone());

        let base = std::env::var("PATH").unwrap_or_default();
        let path = cli
            .as_deref()
            .map(|cli| crate::agents::known_paths::prepend_binary_dir(cli, &base))
            .unwrap_or(base);
        #[cfg(unix)]
        let path = crate::agents::known_paths::augment(&path)
            .to_string_lossy()
            .into_owned();
        command.env("PATH", path);
        for arg in &args {
            command.arg(arg);
        }

        let child = pair.slave.spawn_command(command).map_err(spawn_err)?;

        // The parent must not hold the slave side, or reads never see EOF.
        drop(pair.slave);

        let reader = pair.master.try_clone_reader().map_err(spawn_err)?;
        let writer = pair.master.take_writer().map_err(spawn_err)?;
        let killer = child.clone_killer();
        let master = pair.master;

        let info = SessionInfo {
            id: id.clone(),
            kind: spec.kind.as_str().to_string(),
            program: program.to_string_lossy().to_string(),
            cwd: cwd.to_string_lossy().to_string(),
            cols,
            rows,
            node_id: spec.node_id.clone(),
            workspace_id: spec.workspace_id.clone(),
        };

        let pid = child.process_id().unwrap_or(0);
        let session = Arc::new(TerminalSession::new(
            info.clone(),
            master,
            writer,
            killer,
            pid,
            sink,
        ));

        // Register before starting the reader thread so an immediate exit cannot
        // race the insertion.
        self.sessions
            .lock()
            .map_err(|_| spawn_err("session registry lock poisoned"))?
            .insert(id.clone(), session.clone());

        self.spawn_reader(id, reader, child, session);
        Ok(info)
    }

    fn spawn_reader(
        &self,
        id: String,
        mut reader: Box<dyn Read + Send>,
        mut child: Box<dyn Child + Send + Sync>,
        session: Arc<TerminalSession>,
    ) {
        let manager = self.clone();
        std::thread::spawn(move || {
            let mut buffer = [0u8; 8192];
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(read) => session.emit_output(&buffer[..read]),
                    Err(error) => {
                        session.emit_error(&error.to_string());
                        break;
                    }
                }
            }

            let (code, signal) = match child.wait() {
                Ok(status) => (
                    Some(status.exit_code() as i32),
                    status.signal().map(str::to_string),
                ),
                Err(_) => (None, None),
            };

            session.emit_exit(code, signal);
            manager.remove(&id);
        });
    }

    fn remove(&self, id: &str) {
        if let Ok(mut sessions) = self.sessions.lock() {
            sessions.remove(id);
        }
    }

    fn get(&self, id: &str) -> AppResult<Arc<TerminalSession>> {
        self.sessions
            .lock()
            .map_err(|_| AppError::SessionNotFound(id.to_string()))?
            .get(id)
            .cloned()
            .ok_or_else(|| AppError::SessionNotFound(id.to_string()))
    }

    pub fn write(&self, id: &str, data: &[u8]) -> AppResult<()> {
        self.get(id)?.write(data)
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) -> AppResult<()> {
        self.get(id)?
            .resize(cols.clamp(1, 1000), rows.clamp(1, 1000))
    }

    pub fn kill(&self, id: &str) -> AppResult<()> {
        self.get(id)?.kill()
    }

    /// Terminate the live session attached to a canvas node, if any.
    pub fn kill_by_node(&self, node_id: &str) -> AppResult<()> {
        if let Some(session) = self.session_by_node(node_id) {
            session.kill()?;
        }
        Ok(())
    }

    pub fn list(&self) -> Vec<SessionInfo> {
        self.sessions
            .lock()
            .map(|sessions| {
                sessions
                    .values()
                    .map(|session| session.info.clone())
                    .collect()
            })
            .unwrap_or_default()
    }

    pub fn info(&self, id: &str) -> AppResult<SessionInfo> {
        Ok(self.get(id)?.info.clone())
    }

    /// Return the live session attached to a canvas node, if any.
    pub fn find_by_node(&self, node_id: &str) -> Option<SessionInfo> {
        self.session_by_node(node_id)
            .map(|session| session.info.clone())
    }

    pub fn attach_by_node(
        &self,
        node_id: &str,
        sink: Arc<dyn TerminalSink>,
    ) -> AppResult<SessionInfo> {
        let session = self
            .session_by_node(node_id)
            .ok_or_else(|| AppError::SessionNotFound(node_id.to_string()))?;
        session.attach(sink);
        Ok(session.info.clone())
    }

    fn session_by_node(&self, node_id: &str) -> Option<Arc<TerminalSession>> {
        self.sessions.lock().ok().and_then(|sessions| {
            sessions
                .values()
                .filter(|session| session.info.node_id.as_deref() == Some(node_id))
                .min_by_key(|session| session.info.id.clone())
                .cloned()
        })
    }

    /// Terminate every session, including descendants, on application exit.
    pub fn shutdown_all(&self) {
        let sessions: Vec<Arc<TerminalSession>> = self
            .sessions
            .lock()
            .map(|sessions| sessions.values().cloned().collect())
            .unwrap_or_default();

        terminate(&sessions, false);
        if !sessions.is_empty() {
            std::thread::sleep(std::time::Duration::from_millis(200));
        }
        terminate(&sessions, true);

        for session in &sessions {
            let _ = session.kill();
        }
    }
}

fn terminate(sessions: &[Arc<TerminalSession>], force: bool) {
    #[cfg(unix)]
    {
        use nix::sys::signal::Signal;
        let signal = if force {
            Signal::SIGKILL
        } else {
            Signal::SIGTERM
        };
        for session in sessions {
            session.signal_descendants(signal);
            session.signal_group(signal);
        }
    }
    #[cfg(windows)]
    for session in sessions {
        session.terminate_tree(force);
    }
}

fn spawn_err(error: impl std::fmt::Display) -> AppError {
    AppError::Spawn(error.to_string())
}

fn resolve_launch(spec: &TerminalSpec) -> AppResult<(PathBuf, Vec<String>)> {
    match spec.kind {
        SessionKind::Shell => Ok((default_shell()?, default_shell_args())),
        SessionKind::Agent => {
            let id = spec.provider.as_deref().ok_or_else(|| {
                AppError::InvalidInput("an agent session requires a provider id".into())
            })?;
            let provider = crate::agents::provider(id)
                .ok_or_else(|| AppError::InvalidInput(format!("unknown agent provider: {id}")))?;
            let config = spec.config.clone().unwrap_or_default();
            let config = crate::domain::agent_preset::validate_config(&config)?;
            Ok((
                provider.resolve_program()?,
                provider.launch_args_for(&config)?,
            ))
        }
    }
}

fn default_shell_args() -> Vec<String> {
    if cfg!(windows) {
        Vec::new()
    } else {
        vec!["-l".to_string()]
    }
}

fn default_shell() -> AppResult<PathBuf> {
    #[cfg(windows)]
    {
        for candidate in ["pwsh.exe", "powershell.exe", "cmd.exe"] {
            if let Ok(path) = which::which(candidate) {
                return Ok(path);
            }
        }
        Err(AppError::Spawn(
            "no supported shell found on Windows".into(),
        ))
    }

    #[cfg(not(windows))]
    {
        if let Ok(shell) = std::env::var("SHELL")
            && !shell.is_empty()
            && Path::new(&shell).is_file()
        {
            return Ok(PathBuf::from(shell));
        }
        for candidate in ["/bin/zsh", "/bin/bash", "/bin/sh"] {
            if Path::new(candidate).is_file() {
                return Ok(PathBuf::from(candidate));
            }
        }
        Err(AppError::Spawn("no supported shell found".into()))
    }
}

#[cfg(test)]
#[path = "../__tests__/terminal_manager.rs"]
mod tests;
