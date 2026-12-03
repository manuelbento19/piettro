use std::collections::HashMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use piettro_control::protocol::{ENV_CLI, ENV_ENDPOINT, ENV_SESSION, ENV_TOKEN, ENV_WORKSPACE};
use portable_pty::{Child, CommandBuilder, PtySize, native_pty_system};
use uuid::Uuid;

use crate::errors::{AppError, AppResult};
use crate::terminal::events::TerminalSink;
use crate::terminal::session::TerminalSession;
use crate::terminal::{SessionInfo, SessionKind, TerminalSpec};

/// Owns all live terminal sessions.
#[derive(Clone, Default)]
pub struct TerminalManager {
    sessions: Arc<Mutex<HashMap<String, Arc<TerminalSession>>>>,
    env: Arc<Mutex<HashMap<String, String>>>,
}

impl TerminalManager {
    pub fn new() -> Self {
        Self::default()
    }

    /// Set the environment shared by every session started from now on.
    pub fn set_control_env(&self, endpoint: &str, token: &str, cli: &Path) {
        let Ok(mut env) = self.env.lock() else {
            return;
        };
        env.insert(ENV_ENDPOINT.into(), endpoint.into());
        env.insert(ENV_TOKEN.into(), token.into());
        env.insert(ENV_CLI.into(), cli.to_string_lossy().into_owned());
    }

    /// Spawn a new PTY session and begin streaming its output to `sink`.
    pub fn start(
        &self,
        spec: &TerminalSpec,
        sink: Arc<dyn TerminalSink>,
    ) -> AppResult<SessionInfo> {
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
        if let Some(workspace) = spec
            .workspace_id
            .as_deref()
            .filter(|id| !id.trim().is_empty())
        {
            command.env(ENV_WORKSPACE, workspace.trim());
        }
        if let Some(home) = home_dir() {
            command.env("HOME", &home);
        }
        let shared_env = self.env.lock().map_err(spawn_err)?;
        for (key, value) in shared_env.iter() {
            command.env(key, value);
        }
        let cli = shared_env.get(ENV_CLI).cloned();
        drop(shared_env);

        let base = std::env::var("PATH").unwrap_or_default();
        let mut path = cli
            .as_deref()
            .map(|cli| path_with_cli(cli, &base))
            .unwrap_or(base);
        #[cfg(unix)]
        {
            path = crate::agents::known_paths::augment(&path)
                .to_string_lossy()
                .into_owned();
        }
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

fn home_dir() -> Option<PathBuf> {
    let variable = if cfg!(windows) { "USERPROFILE" } else { "HOME" };
    std::env::var_os(variable).map(PathBuf::from)
}

fn path_with_cli(cli: &str, base: &str) -> String {
    let Some(parent) = Path::new(cli)
        .parent()
        .filter(|dir| !dir.as_os_str().is_empty())
    else {
        return base.to_string();
    };

    let mut paths = vec![parent.to_path_buf()];
    paths.extend(std::env::split_paths(base));
    std::env::join_paths(paths)
        .map(|value| value.to_string_lossy().into_owned())
        .unwrap_or_else(|_| base.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;
    use std::time::{Duration, Instant};

    #[test]
    fn spec_requires_a_working_directory() {
        let mut spec = shell_spec();
        spec.cwd = None;
        assert_eq!(spec.validated().unwrap_err().code(), "invalid_input");
    }

    #[test]
    fn session_receives_the_workspace_id() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let mut spec = shell_spec();
        spec.workspace_id = Some("ws-1".into());

        let info = manager
            .start(&spec, collector.clone())
            .expect("session should start");
        assert!(
            drive(
                &manager,
                &info.id,
                b"printf '%s' \"$PIETTRO_WORKSPACE_ID\"; exit 0\n",
                &collector,
                None,
                Duration::from_secs(20),
            ),
            "session should exit within the timeout"
        );
        assert!(
            collector.output().contains("ws-1"),
            "output was: {:?}",
            collector.output()
        );
    }

    #[test]
    fn cli_directory_is_added_to_the_session_path() {
        let base = std::env::join_paths([PathBuf::from("usr"), PathBuf::from("bin")])
            .unwrap()
            .to_string_lossy()
            .into_owned();
        let cli = Path::new("cli")
            .join("piettro")
            .to_string_lossy()
            .into_owned();

        let path = path_with_cli(&cli, &base);
        let entries: Vec<PathBuf> = std::env::split_paths(&path).collect();
        assert_eq!(entries.first(), Some(&PathBuf::from("cli")));
        assert!(entries.contains(&PathBuf::from("usr")));
        assert!(entries.contains(&PathBuf::from("bin")));
    }

    #[derive(Default)]
    struct Collector {
        output: Mutex<Vec<u8>>,
        exit: Mutex<Option<(Option<i32>, Option<String>)>>,
    }

    impl Collector {
        fn exited(&self) -> bool {
            self.exit.lock().unwrap().is_some()
        }

        fn exit(&self) -> Option<(Option<i32>, Option<String>)> {
            self.exit.lock().unwrap().clone()
        }

        fn output(&self) -> String {
            String::from_utf8_lossy(&self.output.lock().unwrap()).into_owned()
        }
    }

    impl TerminalSink for Collector {
        fn output(&self, bytes: &[u8]) {
            self.output.lock().unwrap().extend_from_slice(bytes);
        }
        fn exit(&self, code: Option<i32>, signal: Option<String>) {
            *self.exit.lock().unwrap() = Some((code, signal));
        }
        fn error(&self, _message: &str) {}
    }

    fn wait_until(mut done: impl FnMut() -> bool, timeout: Duration) -> bool {
        let deadline = Instant::now() + timeout;
        while Instant::now() < deadline {
            if done() {
                return true;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        done()
    }

    fn drive(
        manager: &TerminalManager,
        id: &str,
        command: &[u8],
        collector: &Collector,
        expected_output: Option<&str>,
        timeout: Duration,
    ) -> bool {
        wait_until(
            || {
                let _ = manager.write(id, command);
                match expected_output {
                    Some(needle) => collector.output().contains(needle),
                    None => collector.exited(),
                }
            },
            timeout,
        )
    }

    fn shell_spec() -> TerminalSpec {
        TerminalSpec {
            kind: SessionKind::Shell,
            provider: None,
            config: None,
            role: None,
            cwd: Some(std::env::temp_dir().to_string_lossy().to_string()),
            node_id: None,
            workspace_id: None,
            cols: 80,
            rows: 24,
        }
    }

    #[test]
    fn default_shell_exists() {
        let shell = default_shell().expect("a shell should be resolvable");
        assert!(shell.is_file(), "{} should exist", shell.display());
    }

    #[test]
    fn agent_program_resolution_is_allowlisted() {
        let provider = crate::agents::provider("opencode").expect("opencode should be registered");
        match provider.resolve_program() {
            Ok(path) => assert!(path.is_file()),
            Err(error) => assert_eq!(error.code(), "provider_not_installed"),
        }
    }

    #[test]
    fn agent_spec_requires_a_known_provider() {
        for provider in [None, Some("definitely-not-registered".to_string())] {
            let spec = TerminalSpec {
                kind: SessionKind::Agent,
                provider,
                config: None,
                role: None,
                cwd: None,
                node_id: None,
                workspace_id: None,
                cols: 80,
                rows: 24,
            };
            assert_eq!(resolve_launch(&spec).unwrap_err().code(), "invalid_input");
        }
    }

    #[test]
    fn agent_spec_rejects_unsafe_config() {
        let spec = TerminalSpec {
            kind: SessionKind::Agent,
            provider: Some("opencode".into()),
            config: Some(crate::domain::agent_preset::AgentLaunchConfig {
                model: Some("--dangerous".into()),
                agent: None,
            }),
            role: None,
            cwd: None,
            node_id: None,
            workspace_id: None,
            cols: 80,
            rows: 24,
        };
        assert_eq!(resolve_launch(&spec).unwrap_err().code(), "invalid_input");
    }

    #[test]
    fn spawns_session_streams_output_and_reports_exit() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());

        let info = manager
            .start(&shell_spec(), collector.clone())
            .expect("session should start");
        assert!(!info.id.is_empty());
        assert_eq!(manager.list().len(), 1);

        assert!(
            drive(
                &manager,
                &info.id,
                b"printf 'PIETTRO_%s\\n' OK; exit 7\n",
                &collector,
                None,
                Duration::from_secs(20),
            ),
            "session should exit within the timeout"
        );

        let output = collector.output();
        assert!(output.contains("PIETTRO_OK"), "output was: {output:?}");
        assert_eq!(collector.exit().unwrap().0, Some(7));
        assert!(wait_until(
            || manager.list().is_empty(),
            Duration::from_secs(20)
        ));
    }

    #[test]
    fn writing_to_unknown_session_is_an_error() {
        let manager = TerminalManager::new();
        let error = manager.write("does-not-exist", b"x").unwrap_err();
        assert_eq!(error.code(), "session_not_found");
    }

    #[test]
    fn finds_a_session_by_canvas_node() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let mut spec = shell_spec();
        spec.node_id = Some("node-1".into());

        let info = manager
            .start(&spec, collector.clone())
            .expect("session should start");

        assert_eq!(manager.find_by_node("node-1").unwrap().id, info.id);
        assert!(manager.find_by_node("node-2").is_none());

        manager.kill(&info.id).expect("kill should succeed");
        assert!(wait_until(
            || manager.find_by_node("node-1").is_none(),
            Duration::from_secs(20)
        ));
    }

    #[test]
    fn attached_sink_receives_replay_and_live_output() {
        let manager = TerminalManager::new();
        let first = Arc::new(Collector::default());
        let mut spec = shell_spec();
        spec.node_id = Some("node-attach".into());

        let info = manager
            .start(&spec, first.clone())
            .expect("session should start");
        manager
            .write(
                &info.id,
                b"printf 'BEFORE\\n'; read line; printf 'AFTER\\n'; exit 0\n",
            )
            .unwrap();
        assert!(wait_until(
            || first.output().contains("BEFORE"),
            Duration::from_secs(20)
        ));

        let second = Arc::new(Collector::default());
        let attached = manager
            .attach_by_node("node-attach", second.clone())
            .expect("attach should succeed");
        assert_eq!(attached.id, info.id);
        assert!(wait_until(
            || second.output().contains("BEFORE"),
            Duration::from_secs(20)
        ));

        manager.write(&info.id, b"resume\n").unwrap();
        assert!(wait_until(
            || second.output().contains("AFTER") && first.output().contains("AFTER"),
            Duration::from_secs(20)
        ));
        assert!(wait_until(
            || second.exited() && first.exited(),
            Duration::from_secs(20)
        ));
    }

    #[test]
    fn resizing_is_propagated_to_the_pty() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let info = manager
            .start(&shell_spec(), collector.clone())
            .expect("session should start");

        manager
            .resize(&info.id, 100, 40)
            .expect("resize should succeed");

        assert!(
            drive(
                &manager,
                &info.id,
                b"stty size; exit 0\n",
                &collector,
                None,
                Duration::from_secs(20),
            ),
            "session should exit within the timeout"
        );

        let output = collector.output();
        assert!(
            output.contains("40 100"),
            "resize should be reflected by stty, output was: {output:?}"
        );
    }

    #[test]
    fn streams_output_then_kill_stops_and_cleans_up() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let info = manager
            .start(&shell_spec(), collector.clone())
            .expect("session should start");

        assert!(
            drive(
                &manager,
                &info.id,
                b"printf 'STREAM_%s' OK; read line\n",
                &collector,
                Some("STREAM_OK"),
                Duration::from_secs(20),
            ),
            "output should be streamed while the process is still alive"
        );
        assert!(!collector.exited(), "the process should still be running");

        manager.kill(&info.id).expect("kill should succeed");
        assert!(wait_until(|| collector.exited(), Duration::from_secs(20)));
        assert!(wait_until(
            || manager.list().is_empty(),
            Duration::from_secs(20)
        ));
    }

    #[cfg(unix)]
    #[test]
    fn abnormal_exit_reports_a_signal() {
        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let info = manager
            .start(&shell_spec(), collector.clone())
            .expect("session should start");

        assert!(
            drive(
                &manager,
                &info.id,
                b"kill -9 $$\n",
                &collector,
                None,
                Duration::from_secs(20),
            ),
            "session should exit within the timeout"
        );

        let (_code, signal) = collector.exit().unwrap();
        assert!(
            signal.is_some(),
            "a signal-terminated process should report a signal"
        );
    }

    #[test]
    fn shutdown_all_terminates_every_session() {
        let manager = TerminalManager::new();
        let mut collectors = Vec::new();
        for _ in 0..3 {
            let collector = Arc::new(Collector::default());
            manager
                .start(&shell_spec(), collector.clone())
                .expect("session should start");
            collectors.push(collector);
        }
        assert_eq!(manager.list().len(), 3);

        manager.shutdown_all();

        for collector in &collectors {
            assert!(
                wait_until(|| collector.exited(), Duration::from_secs(20)),
                "every session should be terminated on shutdown"
            );
        }
    }

    #[cfg(unix)]
    #[test]
    fn shutdown_all_kills_background_descendants() {
        use std::process::Command;

        fn process_alive(pid: i32) -> bool {
            Command::new("/bin/kill")
                .arg("-0")
                .arg(pid.to_string())
                .status()
                .map(|status| status.success())
                .unwrap_or(false)
        }

        fn wait_for_pid_file(path: &std::path::Path, timeout: Duration) -> Option<i32> {
            let start = Instant::now();
            while start.elapsed() < timeout {
                if let Ok(contents) = std::fs::read_to_string(path)
                    && let Ok(pid) = contents.trim().parse::<i32>()
                {
                    return Some(pid);
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            None
        }

        let dir = std::env::temp_dir().join(format!("piettro-bg-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();

        let manager = TerminalManager::new();
        let collector = Arc::new(Collector::default());
        let info = manager
            .start(&shell_spec(), collector)
            .expect("session should start");

        let pid_file = dir.join("grandchild");
        let command = format!("sleep 300 & echo $! > {}\n", pid_file.to_string_lossy());
        let deadline = Instant::now() + Duration::from_secs(20);
        let grandchild = loop {
            let _ = manager.write(&info.id, command.as_bytes());
            if let Some(pid) = wait_for_pid_file(&pid_file, Duration::from_secs(2)) {
                break pid;
            }
            assert!(
                Instant::now() < deadline,
                "grandchild PID should be recorded"
            );
        };
        assert!(
            process_alive(grandchild),
            "background job should be running"
        );

        manager.shutdown_all();

        let start = Instant::now();
        while process_alive(grandchild) && start.elapsed() < Duration::from_secs(20) {
            std::thread::sleep(Duration::from_millis(50));
        }
        let survived = process_alive(grandchild);

        let _ = Command::new("/bin/kill")
            .arg("-9")
            .arg(grandchild.to_string())
            .status();
        std::fs::remove_dir_all(&dir).ok();

        assert!(
            !survived,
            "background descendant survived shutdown (pid {grandchild})"
        );
    }
}
