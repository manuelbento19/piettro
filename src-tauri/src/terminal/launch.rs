use std::collections::HashMap;
use std::path::{Path, PathBuf};

use piettro_control::protocol::ENV_SESSION;
use portable_pty::CommandBuilder;

use crate::errors::{AppError, AppResult};
use crate::terminal::{SessionKind, TerminalSpec};
use crate::utils::home_dir;

pub(super) fn command(
    program: &Path,
    args: &[String],
    cwd: &Path,
    id: &str,
    shared_env: &HashMap<String, String>,
    cli: Option<&Path>,
) -> CommandBuilder {
    let mut command = CommandBuilder::new(program);
    command.cwd(cwd);
    command.env(ENV_SESSION, id);
    if let Some(home) = home_dir() {
        command.env("HOME", &home);
    }
    for (key, value) in shared_env {
        command.env(key, value);
    }

    let base = std::env::var("PATH").unwrap_or_default();
    let path = cli
        .map(|cli| crate::agents::known_paths::prepend_binary_dir(cli, &base))
        .unwrap_or(base);
    #[cfg(unix)]
    let path = crate::agents::known_paths::augment(&path)
        .to_string_lossy()
        .into_owned();
    command.env("PATH", path);
    for arg in args {
        command.arg(arg);
    }
    command
}

pub(super) fn resolve_launch(spec: &TerminalSpec) -> AppResult<(PathBuf, Vec<String>)> {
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

pub(super) fn default_shell() -> AppResult<PathBuf> {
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
