use serde_json::Value;
use tauri::State;

use crate::app::AppState;
use crate::domain::validation::validate_id;
use crate::errors::AppResult;

/// Read an application setting. Returns `null` when the key is unset.
#[tauri::command]
pub fn settings_get(state: State<'_, AppState>, key: String) -> AppResult<Option<Value>> {
    let key = key.trim();
    validate_id(key, "setting key")?;
    state.settings.get(key)
}

/// Write an application setting. The value is any JSON value.
#[tauri::command]
pub fn settings_set(state: State<'_, AppState>, key: String, value: Value) -> AppResult<()> {
    let key = key.trim();
    validate_id(key, "setting key")?;
    state.settings.set(key, &value)
}
