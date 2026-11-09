use tauri::State;

use crate::app::AppState;
use crate::domain::canvas::CanvasData;
use crate::domain::edge::CanvasEdge;
use crate::domain::node::CanvasNode;
use crate::errors::AppResult;

/// Load a workspace's canvas.
#[tauri::command]
pub fn canvas_load(state: State<'_, AppState>, workspace_id: String) -> AppResult<CanvasData> {
    state.canvas.load(&workspace_id)
}

/// Replace a workspace's canvas with the supplied nodes and edges.
#[tauri::command]
pub fn canvas_save(
    state: State<'_, AppState>,
    workspace_id: String,
    nodes: Vec<CanvasNode>,
    edges: Vec<CanvasEdge>,
) -> AppResult<()> {
    state.canvas.save(&workspace_id, &nodes, &edges)
}
