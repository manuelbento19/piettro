use std::path::PathBuf;

use tauri::State;

use crate::app::AppState;
use crate::domain::workspace::{Workspace, WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::WorkspaceFileSummary;
use crate::errors::AppResult;
use crate::repositories::transfer::TransferRepo;

#[tauri::command]
pub fn workspace_inspect(path: String) -> AppResult<WorkspaceFileSummary> {
    TransferRepo::inspect(&PathBuf::from(path))
}

#[tauri::command]
pub fn workspace_export(state: State<'_, AppState>, id: String, path: String) -> AppResult<String> {
    state.transfer.export(&id, &PathBuf::from(path))
}

#[tauri::command]
pub fn workspace_import(
    state: State<'_, AppState>,
    path: String,
    project_path: String,
    name: Option<String>,
    icon: Option<WorkspaceIcon>,
    color: Option<WorkspaceColor>,
) -> AppResult<Workspace> {
    state
        .transfer
        .import(&PathBuf::from(path), project_path, name, icon, color)
}
