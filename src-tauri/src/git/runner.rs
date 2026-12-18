use std::path::{Component, Path, PathBuf};
use std::process::{Command, Output, Stdio};

use super::MAX_DIFF_BYTES;
use crate::agents::known_paths;
use crate::errors::{AppError, AppResult};

fn git_binary() -> PathBuf {
    known_paths::resolve("git").unwrap_or_else(|| PathBuf::from("git"))
}

pub(super) fn base_command(cwd: &Path) -> Command {
    let mut command = Command::new(git_binary());
    command
        .current_dir(cwd)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_MERGE_AUTOEDIT", "no")
        .stdin(Stdio::null());
    command
}

pub(super) fn spawn_error(error: std::io::Error) -> AppError {
    AppError::Git(format!("failed to run git: {error}"))
}

pub(super) fn trim_newlines(bytes: &[u8]) -> String {
    String::from_utf8_lossy(bytes)
        .trim_end_matches(['\r', '\n'])
        .to_string()
}

pub(super) fn check_output(output: Output, args: &[&str]) -> AppResult<String> {
    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let message = if !stderr.is_empty() {
        stderr
    } else if !stdout.is_empty() {
        stdout
    } else {
        format!("git {} failed", args.first().copied().unwrap_or("command"))
    };
    Err(AppError::Git(message))
}

pub(super) fn validate_relative_path(path: &str) -> AppResult<()> {
    if path.is_empty() {
        return Err(AppError::InvalidInput(
            "repository path cannot be empty".into(),
        ));
    }
    if path.contains('\0') {
        return Err(AppError::InvalidInput(
            "repository path contains a NUL byte".into(),
        ));
    }
    let candidate = Path::new(path);
    if candidate.is_absolute() {
        return Err(AppError::InvalidInput(format!(
            "repository path must be relative: {path}"
        )));
    }
    let mut has_name = false;
    for component in candidate.components() {
        match component {
            Component::Normal(_) => has_name = true,
            Component::CurDir => {}
            _ => {
                return Err(AppError::InvalidInput(format!(
                    "invalid repository path: {path}"
                )));
            }
        }
    }
    if !has_name {
        return Err(AppError::InvalidInput(format!(
            "invalid repository path: {path}"
        )));
    }
    Ok(())
}

pub(super) fn truncate_diff(mut text: String) -> String {
    if text.len() <= MAX_DIFF_BYTES {
        return text;
    }
    let mut cut = MAX_DIFF_BYTES;
    while !text.is_char_boundary(cut) {
        cut -= 1;
    }
    text.truncate(cut);
    text.push_str(&format!(
        "\n… diff truncated (limit {} KB).\n",
        MAX_DIFF_BYTES / 1024
    ));
    text
}
