use std::sync::Arc;

use tauri::State;
use tauri::ipc::Channel;

use crate::app::AppState;
use crate::errors::{AppError, AppResult};
use crate::terminal::{RoleSpec, SessionInfo, SessionKind, TerminalEvent, TerminalSpec};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoleSyncResult {
    pub live: bool,
}

/// Start a new terminal session. Output/exit events stream over `on_event`.
#[tauri::command]
pub fn terminal_start(
    state: State<'_, AppState>,
    spec: TerminalSpec,
    on_event: Channel<TerminalEvent>,
) -> AppResult<SessionInfo> {
    let mut spec = spec;
    let workspace_id = spec
        .workspace_id
        .as_deref()
        .filter(|id| !id.trim().is_empty())
        .ok_or_else(|| AppError::InvalidInput("workspace id is required".to_string()))?
        .trim()
        .to_string();

    if spec.cwd.as_deref().is_none_or(str::is_empty) {
        let path = state.workspaces.path_for(&workspace_id)?;
        spec.cwd = Some(path.to_string_lossy().into_owned());
    }

    state.terminals.start(&spec, Arc::new(on_event))
}

/// Send user input to a session's PTY.
#[tauri::command]
pub fn terminal_write(
    state: State<'_, AppState>,
    session_id: String,
    data: String,
) -> AppResult<()> {
    state.terminals.write(&session_id, data.as_bytes())
}

/// Resize a session's PTY.
#[tauri::command]
pub fn terminal_resize(
    state: State<'_, AppState>,
    session_id: String,
    cols: u16,
    rows: u16,
) -> AppResult<()> {
    state.terminals.resize(&session_id, cols, rows)
}

/// Request termination of a session's process.
#[tauri::command]
pub fn terminal_kill(state: State<'_, AppState>, session_id: String) -> AppResult<()> {
    state.terminals.kill(&session_id)
}

/// Request termination of the session attached to a canvas node, if any.
#[tauri::command]
pub fn terminal_kill_by_node(state: State<'_, AppState>, node_id: String) -> AppResult<()> {
    state.terminals.kill_by_node(&node_id)
}

#[tauri::command]
pub fn terminal_attach_by_node(
    state: State<'_, AppState>,
    node_id: String,
    on_event: Channel<TerminalEvent>,
) -> AppResult<SessionInfo> {
    state.terminals.attach_by_node(&node_id, Arc::new(on_event))
}

/// List live sessions.
#[tauri::command]
pub fn terminal_list(state: State<'_, AppState>) -> Vec<SessionInfo> {
    state.terminals.list()
}

/// Rewrite an agent's role files and, when it is running, ask it to reload them.
#[tauri::command]
pub fn terminal_sync_role(
    state: State<'_, AppState>,
    node_id: String,
    role: Option<RoleSpec>,
) -> AppResult<RoleSyncResult> {
    let Some(session) = state.terminals.find_by_node(&node_id) else {
        return Ok(RoleSyncResult { live: false });
    };
    if session.kind != SessionKind::Agent.as_str() {
        return Ok(RoleSyncResult { live: false });
    }
    let Some(workspace_id) = session.workspace_id.as_deref() else {
        return Ok(RoleSyncResult { live: false });
    };
    let workspace = state.workspaces.path_for(workspace_id)?;
    let role_dir = crate::terminal::prepare_role(&workspace, role.as_ref(), Some(workspace_id))?;
    let agents_path = role_dir.join("AGENTS.md");
    let message = format!(
        "[Piettro] Prompt vault updated. Re-read {} now and apply the updated instructions.",
        agents_path.display()
    );
    let mut line = message.into_bytes();
    line.push(b'\r');
    state.terminals.write(&session.id, &line)?;
    Ok(RoleSyncResult { live: true })
}
