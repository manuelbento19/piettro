//! Resolve binaries when a Finder-launched app inherits a minimal `PATH`.

use std::path::PathBuf;
use std::sync::OnceLock;

#[cfg(unix)]
const PATH_BEGIN: &str = "__PIETTRO_PATH_BEGIN__";
#[cfg(unix)]
const PATH_END: &str = "__PIETTRO_PATH_END__";

fn search_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();

    if let Some(home) = home_dir() {
        dirs.push(home.join(".opencode/bin"));
        dirs.push(home.join(".local/bin"));
        dirs.push(home.join(".cargo/bin"));
        dirs.push(home.join(".bun/bin"));
        dirs.push(home.join("Library/pnpm"));
        dirs.push(home.join(".volta/bin"));
    }

    #[cfg(target_os = "macos")]
    {
        dirs.push(PathBuf::from("/opt/homebrew/bin"));
        dirs.push(PathBuf::from("/opt/homebrew/sbin"));
    }
    dirs.push(PathBuf::from("/usr/local/bin"));
    dirs.push(PathBuf::from("/usr/bin"));
    dirs.push(PathBuf::from("/bin"));

    dirs.extend(login_shell_path());

    dirs
}

pub fn resolve(binary: &str) -> Option<PathBuf> {
    if let Ok(path) = which::which(binary) {
        return Some(path);
    }
    let paths = std::env::join_paths(search_dirs()).ok()?;
    which::which_in_global(binary, Some(paths)).ok()?.next()
}

pub fn augment(base: &str) -> std::ffi::OsString {
    let mut dirs = Vec::new();
    let mut seen = std::collections::HashSet::new();

    for dir in std::env::split_paths(base) {
        if !dir.as_os_str().is_empty() && seen.insert(dir.clone()) {
            dirs.push(dir);
        }
    }
    for dir in search_dirs() {
        if seen.insert(dir.clone()) {
            dirs.push(dir);
        }
    }

    std::env::join_paths(dirs).unwrap_or_else(|_| base.into())
}

#[cfg(unix)]
fn login_shell_path() -> Vec<PathBuf> {
    static CACHE: OnceLock<Vec<PathBuf>> = OnceLock::new();
    CACHE.get_or_init(probe_login_shell_path).clone()
}

#[cfg(not(unix))]
fn login_shell_path() -> Vec<PathBuf> {
    Vec::new()
}

#[cfg(unix)]
fn probe_login_shell_path() -> Vec<PathBuf> {
    use std::process::{Command, Stdio};
    use std::time::Duration;

    let shell = std::env::var_os("SHELL")
        .filter(|s| !s.is_empty())
        .map(PathBuf::from)
        .filter(|p| p.is_file())
        .unwrap_or_else(|| PathBuf::from("/bin/sh"));

    // `-ilc` reads `.zprofile`/`.zshrc`, where version managers set their `PATH`.
    let script = format!("printf '{PATH_BEGIN}%s{PATH_END}' \"$PATH\"");
    let mut child = match Command::new(&shell)
        .args(["-ilc", &script])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
    {
        Ok(child) => child,
        Err(_) => return Vec::new(),
    };

    match wait_with_timeout(&mut child, Duration::from_millis(1500)) {
        Some(stdout) => parse_marked_path(&stdout),
        None => {
            let _ = child.kill();
            Vec::new()
        }
    }
}

#[cfg(unix)]
fn wait_with_timeout(
    child: &mut std::process::Child,
    timeout: std::time::Duration,
) -> Option<String> {
    use std::io::Read;

    let deadline = std::time::Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => {
                let mut buf = String::new();
                if let Some(mut out) = child.stdout.take() {
                    let _ = out.read_to_string(&mut buf);
                }
                return Some(buf);
            }
            Ok(Some(_)) => return None,
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    return None;
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            Err(_) => return None,
        }
    }
}

#[cfg(unix)]
fn parse_marked_path(stdout: &str) -> Vec<PathBuf> {
    let Some(start) = stdout.find(PATH_BEGIN) else {
        return Vec::new();
    };
    let rest = &stdout[start + PATH_BEGIN.len()..];
    let Some(end) = rest.find(PATH_END) else {
        return Vec::new();
    };
    split_existing_dirs(&rest[..end])
}

#[cfg(unix)]
fn split_existing_dirs(value: &str) -> Vec<PathBuf> {
    value
        .split(':')
        .map(str::trim)
        .filter(|entry| entry.starts_with('/'))
        .map(PathBuf::from)
        .filter(|path| path.is_dir())
        .collect()
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .filter(|path| !path.as_os_str().is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn resolve_finds_an_absolute_path_for_a_system_binary() {
        let resolved = resolve("sh").expect("sh should resolve");
        assert!(resolved.is_absolute());
    }

    #[test]
    fn resolve_returns_none_for_a_missing_binary() {
        assert!(resolve("definitely-not-a-real-binary-xyz").is_none());
    }

    #[test]
    fn augment_keeps_every_base_path_entry() {
        let base = std::env::var("PATH").unwrap_or_default();
        let augmented = augment(&base);
        let entries: Vec<PathBuf> = std::env::split_paths(&augmented).collect();
        for dir in std::env::split_paths(&base) {
            assert!(entries.contains(&dir), "missing {dir:?}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn parse_marked_path_ignores_profile_noise_around_the_markers() {
        let stdout = format!("Saving session...\n{PATH_BEGIN}/usr/bin:/bin{PATH_END}\nRestored.\n");
        assert_eq!(
            parse_marked_path(&stdout),
            vec![PathBuf::from("/usr/bin"), PathBuf::from("/bin")]
        );
    }

    #[cfg(unix)]
    #[test]
    fn parse_marked_path_without_markers_is_empty() {
        assert!(parse_marked_path("no markers here").is_empty());
    }

    #[cfg(unix)]
    #[test]
    fn split_existing_dirs_drops_relative_and_missing_entries() {
        assert_eq!(
            split_existing_dirs("/usr/bin:relative:/nope/xyz/bin"),
            vec![PathBuf::from("/usr/bin")]
        );
    }
}
