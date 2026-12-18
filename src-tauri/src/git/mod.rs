mod repo;
mod runner;
mod status;

use std::path::Path;

use repo::GitRepo;
use runner::{base_command, check_output, spawn_error, validate_relative_path};

#[cfg(test)]
use crate::domain::git::GitFileChange;
use crate::domain::git::{GitBranch, GitStatus};
use crate::errors::AppResult;

pub const MAX_DIFF_BYTES: usize = 512 * 1024;

pub fn status(path: &Path) -> AppResult<GitStatus> {
    match GitRepo::discover(path)? {
        Some(repo) => repo.status(),
        None => Ok(GitStatus::not_a_repository()),
    }
}

pub fn init(path: &Path) -> AppResult<GitStatus> {
    if let Some(repo) = GitRepo::discover(path)? {
        return repo.status();
    }
    let args = ["init", "-b", "main"];
    let output = base_command(path)
        .args(args)
        .output()
        .map_err(spawn_error)?;
    check_output(output, &args)?;
    GitRepo::open(path)?.status()
}

pub fn diff(path: &Path, file: &str, staged: bool) -> AppResult<String> {
    GitRepo::open(path)?.diff(file, staged)
}

pub fn stage(path: &Path, paths: &[String]) -> AppResult<()> {
    let repo = GitRepo::open(path)?;
    if paths.is_empty() {
        return Ok(());
    }
    for file in paths {
        validate_relative_path(file)?;
    }
    let mut args = vec!["add", "--"];
    args.extend(paths.iter().map(String::as_str));
    repo.run(&args)?;
    Ok(())
}

pub fn unstage(path: &Path, paths: &[String]) -> AppResult<()> {
    let repo = GitRepo::open(path)?;
    if paths.is_empty() {
        return Ok(());
    }
    for file in paths {
        validate_relative_path(file)?;
    }
    let mut args = vec!["reset", "-q", "--"];
    args.extend(paths.iter().map(String::as_str));
    repo.run(&args)?;
    Ok(())
}

pub fn commit(path: &Path, message: &str) -> AppResult<String> {
    GitRepo::open(path)?.commit(message)
}

pub fn branches(path: &Path) -> AppResult<Vec<GitBranch>> {
    GitRepo::open(path)?.branches()
}

pub fn switch_branch(path: &Path, name: &str) -> AppResult<()> {
    GitRepo::open(path)?.switch_branch(name)
}

pub fn create_branch(path: &Path, name: &str) -> AppResult<()> {
    GitRepo::open(path)?.create_branch(name)
}

pub fn fetch(path: &Path) -> AppResult<()> {
    GitRepo::open(path)?.fetch()
}

pub fn pull(path: &Path) -> AppResult<()> {
    GitRepo::open(path)?.pull()
}

pub fn push(path: &Path) -> AppResult<()> {
    GitRepo::open(path)?.push()
}

#[cfg(test)]
#[path = "../__tests__/git.rs"]
mod tests;
