use tauri::State;

use crate::agents::ProviderInfo;
use crate::app::AppState;
use crate::domain::agent_preset::{AgentLaunchConfig, AgentPreset};
use crate::errors::AppResult;

/// List known agent providers with their availability. Never spawns a session.
#[tauri::command]
pub fn agent_list_providers() -> Vec<ProviderInfo> {
    crate::agents::detect_all()
}

/// List reusable global agent presets.
#[tauri::command]
pub fn agent_preset_list(state: State<'_, AppState>) -> AppResult<Vec<AgentPreset>> {
    state.presets.list()
}

/// Create a reusable global agent preset.
#[tauri::command]
pub fn agent_preset_create(
    state: State<'_, AppState>,
    name: String,
    provider: String,
    config: AgentLaunchConfig,
) -> AppResult<AgentPreset> {
    state.presets.create(name, provider, config)
}

/// Update a preset. Affects the next-launched session, not running ones.
#[tauri::command]
pub fn agent_preset_update(
    state: State<'_, AppState>,
    id: String,
    name: String,
    provider: String,
    config: AgentLaunchConfig,
) -> AppResult<AgentPreset> {
    state.presets.update(id, name, provider, config)
}

/// Delete a preset.
#[tauri::command]
pub fn agent_preset_delete(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.presets.delete(id)
}
