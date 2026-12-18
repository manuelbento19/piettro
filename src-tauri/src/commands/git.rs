use tauri::State;

use crate::app::AppState;
use crate::domain::git::{GitBranch, GitStatus};
use crate::errors::AppResult;
use crate::git;

/// Return the Git status of a workspace's project directory.
#[tauri::command]
pub fn git_status(state: State<'_, AppState>, workspace_id: String) -> AppResult<GitStatus> {
    let path = state.workspaces.path_for(&workspace_id)?;
    git::status(&path)
}

/// Initialize a Git repository in the workspace's project directory.
#[tauri::command]
pub fn git_init(state: State<'_, AppState>, workspace_id: String) -> AppResult<GitStatus> {
    let path = state.workspaces.path_for(&workspace_id)?;
    git::init(&path)
}

/// Return the diff for one file, from the index or the working tree.
#[tauri::command]
pub fn git_diff(
    state: State<'_, AppState>,
    workspace_id: String,
    path: String,
    staged: bool,
) -> AppResult<String> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::diff(&root, &path, staged)
}

/// Stage one or more files.
#[tauri::command]
pub fn git_stage(
    state: State<'_, AppState>,
    workspace_id: String,
    paths: Vec<String>,
) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::stage(&root, &paths)
}

/// Unstage one or more files.
#[tauri::command]
pub fn git_unstage(
    state: State<'_, AppState>,
    workspace_id: String,
    paths: Vec<String>,
) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::unstage(&root, &paths)
}

/// Commit the staged changes and return the new HEAD hash.
#[tauri::command]
pub fn git_commit(
    state: State<'_, AppState>,
    workspace_id: String,
    message: String,
) -> AppResult<String> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::commit(&root, &message)
}

/// List local branches for the workspace repository.
#[tauri::command]
pub fn git_branches(state: State<'_, AppState>, workspace_id: String) -> AppResult<Vec<GitBranch>> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::branches(&root)
}

/// Switch to an existing local branch.
#[tauri::command]
pub fn git_branch_switch(
    state: State<'_, AppState>,
    workspace_id: String,
    name: String,
) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::switch_branch(&root, &name)
}

/// Create a new branch from HEAD and switch to it.
#[tauri::command]
pub fn git_branch_create(
    state: State<'_, AppState>,
    workspace_id: String,
    name: String,
) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::create_branch(&root, &name)
}

/// Fetch remote branches and tags.
#[tauri::command]
pub fn git_fetch(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::fetch(&root)
}

/// Fast-forward pull the current branch.
#[tauri::command]
pub fn git_pull(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::pull(&root)
}

/// Push the current branch to its upstream, setting one when possible.
#[tauri::command]
pub fn git_push(state: State<'_, AppState>, workspace_id: String) -> AppResult<()> {
    let root = state.workspaces.path_for(&workspace_id)?;
    git::push(&root)
}
