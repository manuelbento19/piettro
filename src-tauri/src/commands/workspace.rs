use tauri::State;

use crate::app::AppState;
use crate::domain::workspace::Workspace;
use crate::domain::workspace::{WorkspaceColor, WorkspaceIcon};
use crate::errors::AppResult;

#[tauri::command]
pub fn workspace_list(state: State<'_, AppState>) -> AppResult<Vec<Workspace>> {
    state.workspaces.list()
}

#[tauri::command]
pub fn workspace_create(
    state: State<'_, AppState>,
    name: String,
    project_path: String,
    icon: Option<WorkspaceIcon>,
    color: Option<WorkspaceColor>,
) -> AppResult<Workspace> {
    state.workspaces.create(name, project_path, icon, color)
}

#[tauri::command]
pub fn workspace_rename(
    state: State<'_, AppState>,
    id: String,
    name: String,
) -> AppResult<Workspace> {
    state.workspaces.rename(id, name)
}

#[tauri::command]
pub fn workspace_update(
    state: State<'_, AppState>,
    id: String,
    name: String,
    icon: Option<WorkspaceIcon>,
    color: Option<WorkspaceColor>,
) -> AppResult<Workspace> {
    state.workspaces.update(id, name, icon, color)
}

#[tauri::command]
pub fn workspace_open(state: State<'_, AppState>, id: String) -> AppResult<Workspace> {
    state.workspaces.open(id)
}

#[tauri::command]
pub fn workspace_set_viewport(
    state: State<'_, AppState>,
    id: String,
    viewport_x: f64,
    viewport_y: f64,
    viewport_zoom: f64,
) -> AppResult<Workspace> {
    state
        .workspaces
        .set_viewport(id, viewport_x, viewport_y, viewport_zoom)
}

#[tauri::command]
pub fn workspace_delete(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.workspaces.delete(id)
}
