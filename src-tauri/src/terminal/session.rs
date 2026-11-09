use std::io::Write;
use std::sync::Mutex;

use portable_pty::{ChildKiller, MasterPty, PtySize};

use crate::errors::{AppError, AppResult};
use crate::terminal::SessionInfo;

/// A live terminal session. Handles are never persisted.
pub struct TerminalSession {
    pub info: SessionInfo,
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Box<dyn Write + Send>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    pid: u32,
}

impl TerminalSession {
    pub fn new(
        info: SessionInfo,
        master: Box<dyn MasterPty + Send>,
        writer: Box<dyn Write + Send>,
        killer: Box<dyn ChildKiller + Send + Sync>,
        pid: u32,
    ) -> Self {
        Self {
            info,
            master: Mutex::new(master),
            writer: Mutex::new(writer),
            killer: Mutex::new(killer),
            pid,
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
        let mut killer = self
            .killer
            .lock()
            .map_err(|_| AppError::Spawn("terminal killer lock poisoned".into()))?;
        killer
            .kill()
            .map_err(|error| AppError::Spawn(error.to_string()))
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
