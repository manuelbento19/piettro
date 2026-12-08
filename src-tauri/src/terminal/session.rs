use std::io::Write;
use std::sync::{Arc, Mutex};

use portable_pty::{ChildKiller, MasterPty, PtySize};

use crate::errors::{AppError, AppResult};
use crate::terminal::SessionInfo;
use crate::terminal::events::TerminalSink;

const OUTPUT_BUFFER_LIMIT: usize = 64 * 1024;

/// A live terminal session. Handles are never persisted.
pub struct TerminalSession {
    pub info: SessionInfo,
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Box<dyn Write + Send>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    pid: u32,
    sinks: Mutex<Vec<Arc<dyn TerminalSink>>>,
    output_buffer: Mutex<Vec<u8>>,
}

impl TerminalSession {
    pub fn new(
        info: SessionInfo,
        master: Box<dyn MasterPty + Send>,
        writer: Box<dyn Write + Send>,
        killer: Box<dyn ChildKiller + Send + Sync>,
        pid: u32,
        sink: Arc<dyn TerminalSink>,
    ) -> Self {
        Self {
            info,
            master: Mutex::new(master),
            writer: Mutex::new(writer),
            killer: Mutex::new(killer),
            pid,
            sinks: Mutex::new(vec![sink]),
            output_buffer: Mutex::new(Vec::new()),
        }
    }

    pub fn attach(&self, sink: Arc<dyn TerminalSink>) {
        let replay = self
            .output_buffer
            .lock()
            .map(|buffer| buffer.clone())
            .unwrap_or_default();
        if !replay.is_empty() {
            sink.output(&replay);
        }
        if let Ok(mut sinks) = self.sinks.lock() {
            sinks.push(sink);
        }
    }

    pub fn emit_output(&self, bytes: &[u8]) {
        if let Ok(mut buffer) = self.output_buffer.lock() {
            buffer.extend_from_slice(bytes);
            if buffer.len() > OUTPUT_BUFFER_LIMIT {
                let excess = buffer.len() - OUTPUT_BUFFER_LIMIT;
                buffer.drain(..excess);
            }
        }
        self.each_sink(|sink| sink.output(bytes));
    }

    pub fn emit_exit(&self, code: Option<i32>, signal: Option<String>) {
        self.each_sink(|sink| sink.exit(code, signal.clone()));
    }

    pub fn emit_error(&self, message: &str) {
        self.each_sink(|sink| sink.error(message));
    }

    fn each_sink(&self, emit: impl Fn(&Arc<dyn TerminalSink>)) {
        let sinks = self
            .sinks
            .lock()
            .map(|sinks| sinks.clone())
            .unwrap_or_default();
        for sink in sinks {
            emit(&sink);
        }
    }

    pub fn write(&self, data: &[u8]) -> AppResult<()> {
        let mut writer = self
            .writer
            .lock()
            .map_err(|_| AppError::Write("terminal writer lock poisoned".into()))?;
        writer
            .write_all(data)
            .and_then(|_| writer.flush())
            .map_err(|error| AppError::Write(error.to_string()))
    }

    pub fn resize(&self, cols: u16, rows: u16) -> AppResult<()> {
        let master = self
            .master
            .lock()
            .map_err(|_| AppError::Resize("terminal master lock poisoned".into()))?;
        master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|error| AppError::Resize(error.to_string()))
    }

    pub fn kill(&self) -> AppResult<()> {
        #[cfg(windows)]
        {
            let mut killer = self
                .killer
                .lock()
                .map_err(|_| AppError::Spawn("terminal killer lock poisoned".into()))?;
            let _ = killer.kill();
            Ok(())
        }
        #[cfg(not(windows))]
        {
            // portable-pty's Unix killer sends SIGHUP, which an interactive
            // shell can ignore. That leaves the process (and its PTY) alive, so
            // the session never reports an exit. Escalate to SIGKILL across the
            // process group and descendants so a stop request always lands.
            if self.pid == 0 {
                let mut killer = self
                    .killer
                    .lock()
                    .map_err(|_| AppError::Spawn("terminal killer lock poisoned".into()))?;
                return killer
                    .kill()
                    .map_err(|error| AppError::Spawn(error.to_string()));
            }
            self.signal_descendants(nix::sys::signal::Signal::SIGKILL);
            self.signal_group(nix::sys::signal::Signal::SIGKILL);
            Ok(())
        }
    }

    #[cfg(unix)]
    pub fn signal_group(&self, signal: nix::sys::signal::Signal) {
        if self.pid != 0 {
            let _ = nix::sys::signal::killpg(nix::unistd::Pid::from_raw(self.pid as i32), signal);
        }
    }

    #[cfg(unix)]
    pub fn signal_descendants(&self, signal: nix::sys::signal::Signal) {
        if self.pid != 0 {
            for descendant in crate::terminal::process_tree::descendants(self.pid as i32) {
                let _ = nix::sys::signal::kill(nix::unistd::Pid::from_raw(descendant), signal);
            }
        }
    }

    #[cfg(windows)]
    pub fn terminate_tree(&self, force: bool) {
        if self.pid == 0 {
            return;
        }
        let pid = self.pid;
        let mut command = std::process::Command::new("taskkill");
        command.arg("/PID").arg(pid.to_string()).arg("/T");
        if force {
            command.arg("/F");
        }
        let _ = command
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status();
    }
}
