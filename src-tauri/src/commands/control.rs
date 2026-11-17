use piettro_control::ControlError;
use serde_json::Value;
use tauri::State;

use crate::control::AppControl;
use crate::errors::{AppError, AppResult};

#[tauri::command]
pub fn control_respond(
    state: State<'_, AppControl>,
    request_id: String,
    result: Option<Value>,
    error: Option<ControlError>,
) -> AppResult<()> {
    if state.respond(&request_id, result, error) {
        return Ok(());
    }

    Err(AppError::InvalidInput(
        "unknown or expired control request".into(),
    ))
}

#[tauri::command]
pub fn control_set_active_workspace(state: State<'_, AppControl>, workspace_id: Option<String>) {
    state.set_active_workspace(workspace_id);
}
