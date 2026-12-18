use serde::{Deserialize, Serialize};

use crate::errors::{AppError, AppResult};

/// Maximum preset name length, in characters.
const MAX_NAME_LEN: usize = 120;
/// Maximum length of a single launch-config value, in characters.
const MAX_CONFIG_VALUE_LEN: usize = 200;

/// Every provider the application knows about. The registry is a closed
/// allowlist: a preset can only ever reference a provider named here.
pub const ALLOWED_PROVIDERS: [&str; 5] = ["opencode", "claude", "antigravity", "codex", "copilot"];

/// Provider-specific launch configuration. Only some providers consume it, but
/// it is always validated before it can reach a launch path.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentLaunchConfig {
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub agent: Option<String>,
}

impl AgentLaunchConfig {
    /// Parse a stored config, falling back to the default when the JSON is malformed.
    pub fn from_stored_json(raw: &str) -> Self {
        serde_json::from_str(raw).unwrap_or_default()
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPreset {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub config: AgentLaunchConfig,
    pub created_at: String,
    pub updated_at: String,
}

pub fn validate_name(name: &str) -> AppResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("preset name is required".into()));
    }
    if trimmed.chars().count() > MAX_NAME_LEN {
        return Err(AppError::InvalidInput(format!(
            "preset name must be at most {MAX_NAME_LEN} characters"
        )));
    }
    Ok(trimmed.to_string())
}

pub fn validate_provider(provider: &str) -> AppResult<String> {
    let trimmed = provider.trim();
    if !ALLOWED_PROVIDERS.contains(&trimmed) {
        return Err(AppError::InvalidInput(format!(
            "unknown agent provider: {trimmed}"
        )));
    }
    Ok(trimmed.to_string())
}

pub fn validate_config(config: &AgentLaunchConfig) -> AppResult<AgentLaunchConfig> {
    Ok(AgentLaunchConfig {
        model: validate_value("model", config.model.as_deref())?,
        agent: validate_value("agent", config.agent.as_deref())?,
    })
}

/// Normalize and validate an [`AgentLaunchConfig`] value: blank values become
/// `None` and anything that could become an unsafe CLI argument is rejected.
fn validate_value(field: &str, value: Option<&str>) -> AppResult<Option<String>> {
    let Some(value) = value else {
        return Ok(None);
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > MAX_CONFIG_VALUE_LEN {
        return Err(AppError::InvalidInput(format!("{field} is too long")));
    }
    if trimmed.starts_with('-') {
        return Err(AppError::InvalidInput(format!(
            "{field} must not start with '-'"
        )));
    }
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(AppError::InvalidInput(format!(
            "{field} must not contain whitespace or control characters"
        )));
    }
    Ok(Some(trimmed.to_string()))
}

#[cfg(test)]
#[path = "../__tests__/domain_agent_preset.rs"]
mod tests;
