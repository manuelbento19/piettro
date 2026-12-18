use std::path::{Path, PathBuf};
use std::process::Command;

use super::MAX_DIFF_BYTES;
use super::runner::{
    base_command, check_output, spawn_error, trim_newlines, truncate_diff, validate_relative_path,
};
use super::status::parse_status;
use crate::domain::git::{GitBranch, GitStatus};
use crate::errors::{AppError, AppResult};

const BINARY_SNIFF_BYTES: usize = 8000;

pub(super) struct GitRepo {
    root: PathBuf,
}

impl GitRepo {
    pub(super) fn discover(path: &Path) -> AppResult<Option<Self>> {
        if !path.is_dir() {
            return Err(AppError::InvalidInput(format!(
                "project directory does not exist: {}",
                path.display()
            )));
        }
        let output = base_command(path)
            .args(["rev-parse", "--is-inside-work-tree"])
            .output()
            .map_err(spawn_error)?;
        if !output.status.success() || trim_newlines(&output.stdout) != "true" {
            return Ok(None);
        }
        let output = base_command(path)
            .args(["rev-parse", "--show-toplevel"])
            .output()
            .map_err(spawn_error)?;
        if !output.status.success() {
            return Ok(None);
        }
        let root = PathBuf::from(trim_newlines(&output.stdout));
        if root.as_os_str().is_empty() {
            return Ok(None);
        }
        Ok(Some(Self { root }))
    }

    pub(super) fn open(path: &Path) -> AppResult<Self> {
        Self::discover(path)?
            .ok_or_else(|| AppError::Git(format!("not a git repository: {}", path.display())))
    }

    fn command(&self) -> Command {
        base_command(&self.root)
    }

    pub(super) fn run(&self, args: &[&str]) -> AppResult<String> {
        let output = self.command().args(args).output().map_err(spawn_error)?;
        check_output(output, args)
    }

    pub(super) fn status(&self) -> AppResult<GitStatus> {
        let output = self.run(&[
            "status",
            "--porcelain=v2",
            "--branch",
            "-z",
            "--untracked-files=all",
        ])?;
        Ok(parse_status(
            &output,
            self.root.to_string_lossy().into_owned(),
        ))
    }

    fn is_tracked(&self, file: &str) -> AppResult<bool> {
        let output = self
            .command()
            .args(["ls-files", "--error-unmatch", "--", file])
            .output()
            .map_err(spawn_error)?;
        Ok(output.status.success())
    }

    pub(super) fn diff(&self, file: &str, staged: bool) -> AppResult<String> {
        validate_relative_path(file)?;
        if !staged && !self.is_tracked(file)? {
            return self.untracked_diff(file);
        }
        let mut args = vec!["diff", "--no-color", "--no-ext-diff", "--no-textconv"];
        if staged {
            args.push("--cached");
        }
        args.extend(["--", file]);
        Ok(truncate_diff(self.run(&args)?))
    }

    fn untracked_diff(&self, file: &str) -> AppResult<String> {
        let full = self.root.join(file);
        let metadata = std::fs::symlink_metadata(&full)
            .map_err(|error| AppError::Git(format!("cannot read {file}: {error}")))?;
        if metadata.file_type().is_symlink() {
            let target = std::fs::read_link(&full)
                .map_err(|error| AppError::Git(format!("cannot read {file}: {error}")))?;
            return Ok(format!(
                "diff --git a/{0} b/{0}\nnew file mode 120000\n--- /dev/null\n+++ b/{0}\n@@ -0,0 +1 @@\n+{1}\n",
                file,
                target.to_string_lossy()
            ));
        }
        if metadata.len() as usize > MAX_DIFF_BYTES {
            return Ok(format!(
                "Diff too large to display (limit {} KB).\n",
                MAX_DIFF_BYTES / 1024
            ));
        }
        let bytes = std::fs::read(&full)
            .map_err(|error| AppError::Git(format!("cannot read {file}: {error}")))?;
        if bytes.iter().take(BINARY_SNIFF_BYTES).any(|byte| *byte == 0) {
            return Ok(format!("Binary file {file} (untracked)\n"));
        }
        let content = String::from_utf8_lossy(&bytes);
        let line_count = content.lines().count();
        let mut out = format!(
            "diff --git a/{0} b/{0}\nnew file mode 100644\n--- /dev/null\n+++ b/{0}\n",
            file
        );
        if line_count == 0 {
            out.push_str("@@ -0,0 +0,0 @@\n");
        } else {
            out.push_str(&format!("@@ -0,0 +1,{line_count} @@\n"));
            for line in content.lines() {
                out.push('+');
                out.push_str(line);
                out.push('\n');
            }
            if !content.ends_with('\n') {
                out.push_str("\\ No newline at end of file\n");
            }
        }
        Ok(truncate_diff(out))
    }

    fn has_staged_changes(&self) -> AppResult<bool> {
        let output = self
            .command()
            .args(["diff", "--cached", "--quiet", "--exit-code"])
            .output()
            .map_err(spawn_error)?;
        match output.status.code() {
            Some(0) => Ok(false),
            Some(1) => Ok(true),
            _ => Err(AppError::Git(
                String::from_utf8_lossy(&output.stderr).trim().to_string(),
            )),
        }
    }

    pub(super) fn commit(&self, message: &str) -> AppResult<String> {
        let message = message.trim();
        if message.is_empty() {
            return Err(AppError::InvalidInput(
                "commit message cannot be empty".into(),
            ));
        }
        if !self.has_staged_changes()? {
            return Err(AppError::InvalidInput("no staged changes to commit".into()));
        }
        self.run(&["commit", "-m", message])?;
        Ok(trim_newlines(self.run(&["rev-parse", "HEAD"])?.as_bytes()))
    }

    pub(super) fn branches(&self) -> AppResult<Vec<GitBranch>> {
        let output = self.run(&[
            "for-each-ref",
            "--format=%(refname:short)%09%(HEAD)%09%(upstream:short)",
            "refs/heads",
        ])?;
        let mut branches = Vec::new();
        for line in output.lines() {
            if line.is_empty() {
                continue;
            }
            let mut parts = line.splitn(3, '\t');
            let name = parts.next().unwrap_or("");
            if name.is_empty() {
                continue;
            }
            let head = parts.next().unwrap_or("");
            let upstream = parts.next().unwrap_or("");
            branches.push(GitBranch {
                name: name.to_string(),
                current: head == "*",
                upstream: (!upstream.is_empty()).then(|| upstream.to_string()),
            });
        }
        if !branches.iter().any(|branch| branch.current)
            && let Ok(output) = self
                .command()
                .args(["symbolic-ref", "--quiet", "--short", "HEAD"])
                .output()
            && output.status.success()
        {
            let name = trim_newlines(&output.stdout);
            if !name.is_empty() && !branches.iter().any(|branch| branch.name == name) {
                branches.insert(
                    0,
                    GitBranch {
                        name,
                        current: true,
                        upstream: None,
                    },
                );
            }
        }
        Ok(branches)
    }

    fn validate_branch_name(&self, name: &str) -> AppResult<String> {
        let trimmed = name.trim();
        if trimmed.is_empty() {
            return Err(AppError::InvalidInput("branch name cannot be empty".into()));
        }
        if trimmed.starts_with('-') {
            return Err(AppError::InvalidInput(format!(
                "invalid branch name: {trimmed}"
            )));
        }
        let output = self
            .command()
            .args(["check-ref-format", "--branch", trimmed])
            .output()
            .map_err(spawn_error)?;
        if !output.status.success() {
            return Err(AppError::InvalidInput(format!(
                "invalid branch name: {trimmed}"
            )));
        }
        let canonical = trim_newlines(&output.stdout);
        if canonical.is_empty() {
            return Err(AppError::InvalidInput(format!(
                "invalid branch name: {trimmed}"
            )));
        }
        Ok(canonical)
    }

    pub(super) fn switch_branch(&self, name: &str) -> AppResult<()> {
        let name = self.validate_branch_name(name)?;
        self.run(&["switch", &name])?;
        Ok(())
    }

    pub(super) fn create_branch(&self, name: &str) -> AppResult<()> {
        let name = self.validate_branch_name(name)?;
        self.run(&["switch", "-c", &name])?;
        Ok(())
    }

    pub(super) fn fetch(&self) -> AppResult<()> {
        self.run(&["fetch"])?;
        Ok(())
    }

    pub(super) fn pull(&self) -> AppResult<()> {
        self.run(&["pull", "--ff-only"])?;
        Ok(())
    }

    pub(super) fn push(&self) -> AppResult<()> {
        let branch = trim_newlines(self.run(&["branch", "--show-current"])?.as_bytes());
        if branch.is_empty() {
            return Err(AppError::InvalidInput(
                "cannot push from a detached HEAD".into(),
            ));
        }
        let upstream = self
            .command()
            .args(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"])
            .output()
            .map_err(spawn_error)?;
        if upstream.status.success() {
            self.run(&["push"])?;
            return Ok(());
        }
        let remotes = self.run(&["remote"])?;
        let remotes: Vec<&str> = remotes
            .lines()
            .map(str::trim)
            .filter(|remote| !remote.is_empty())
            .collect();
        let remote = if remotes.contains(&"origin") {
            "origin".to_string()
        } else if remotes.len() == 1 {
            remotes[0].to_string()
        } else if remotes.is_empty() {
            return Err(AppError::InvalidInput("no git remote configured".into()));
        } else {
            return Err(AppError::InvalidInput(
                "no upstream configured for the current branch; set one in a terminal first".into(),
            ));
        };
        self.run(&["push", "--set-upstream", &remote, &branch])?;
        Ok(())
    }
}
