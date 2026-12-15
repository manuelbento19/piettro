use tauri::State;

use crate::app::AppState;
use crate::domain::prompt::PromptEntry;
use crate::errors::AppResult;

/// List reusable global prompts/instructions.
#[tauri::command]
pub fn prompt_list(state: State<'_, AppState>) -> AppResult<Vec<PromptEntry>> {
    state.prompts.list()
}

/// Create a reusable global prompt.
#[tauri::command]
pub fn prompt_create(
    state: State<'_, AppState>,
    name: String,
    content: String,
) -> AppResult<PromptEntry> {
    state.prompts.create(name, content)
}

/// Update a stored prompt. Affects future agent launches, not running sessions.
#[tauri::command]
pub fn prompt_update(
    state: State<'_, AppState>,
    id: String,
    name: String,
    content: String,
) -> AppResult<PromptEntry> {
    state.prompts.update(id, name, content)
}

/// Delete a stored prompt.
#[tauri::command]
pub fn prompt_delete(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.prompts.delete(id)
}
