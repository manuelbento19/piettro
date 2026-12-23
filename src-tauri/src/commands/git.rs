use std::path::PathBuf;

use tauri::State;

use crate::app::AppState;
use crate::domain::git::{GitBranch, GitStatus};
use crate::errors::{AppError, AppResult};
use crate::git;

fn workspace_path(state: &State<'_, AppState>, workspace_id: &str) -> AppResult<PathBuf> {
    state.workspaces.path_for(workspace_id)
}

async fn run_git<T, F>(task: F) -> AppResult<T>
where
    T: Send + 'static,
    F: FnOnce() -> AppResult<T> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(task)
        .await
        .map_err(|error| AppError::Git(format!("git task failed: {error}")))?
}

/// Return the Git status of a workspace's project directory.
#[tauri::command]
pub async fn git_status(state: State<'_, AppState>, workspace_id: String) -> AppResult<GitStatus> {
    let path = workspace_path(&state, &workspace_id)?;
    run_git(move || git::status(&path)).await
}

/// Initialize a Git repository in the workspace's project directory.
#[tauri::command]
pub async fn git_init(state: State<'_, AppState>, workspace_id: String) -> AppResult<GitStatus> {
    let path = workspace_path(&state, &workspace_id)?;
    run_git(move || git::init(&path)).await
}

/// Return the diff for one file, from the index or the working tree.
#[tauri::command]
pub async fn git_diff(
    state: State<'_, AppState>,
    workspace_id: String,
    path: String,
    staged: bool,
) -> AppResult<String> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::diff(&root, &path, staged)).await
}

/// Stage one or more files.
#[tauri::command]
pub async fn git_stage(
    state: State<'_, AppState>,
    workspace_id: String,
    paths: Vec<String>,
) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::stage(&root, &paths)).await
}

/// Unstage one or more files.
#[tauri::command]
pub async fn git_unstage(
    state: State<'_, AppState>,
    workspace_id: String,
    paths: Vec<String>,
) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::unstage(&root, &paths)).await
}

/// Commit the staged changes and return the new HEAD hash.
#[tauri::command]
pub async fn git_commit(
    state: State<'_, AppState>,
    workspace_id: String,
    message: String,
) -> AppResult<String> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::commit(&root, &message)).await
}

/// List local branches for the workspace repository.
#[tauri::command]
pub async fn git_branches(
    state: State<'_, AppState>,
    workspace_id: String,
) -> AppResult<Vec<GitBranch>> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::branches(&root)).await
}

/// Switch to an existing local branch.
#[tauri::command]
pub async fn git_branch_switch(
    state: State<'_, AppState>,
    workspace_id: String,
    name: String,
) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::switch_branch(&root, &name)).await
}

/// Create a new branch from HEAD and switch to it.
#[tauri::command]
pub async fn git_branch_create(
    state: State<'_, AppState>,
    workspace_id: String,
    name: String,
) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::create_branch(&root, &name)).await
}

/// Fetch remote branches and tags.
#[tauri::command]
pub async fn git_fetch(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::fetch(&root)).await
}

/// Fast-forward pull the current branch.
#[tauri::command]
pub async fn git_pull(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::pull(&root)).await
}

/// Push the current branch to its upstream, setting one when possible.
#[tauri::command]
pub async fn git_push(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = workspace_path(&state, &workspace_id)?;
    run_git(move || git::push(&root)).await
}
