use serde::{Deserialize, Serialize};

use crate::errors::{AppError, AppResult};

/// Maximum prompt name length, in characters.
const MAX_NAME_LEN: usize = 120;
/// Maximum prompt content length, in bytes. Matches the role instruction budget
/// that is written into the workspace at launch.
const MAX_CONTENT_BYTES: usize = 8_000;

/// A reusable instruction snippet stored in the global prompt vault.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PromptEntry {
    pub id: String,
    pub name: String,
    pub content: String,
    pub created_at: String,
    pub updated_at: String,
}

pub fn validate_name(name: &str) -> AppResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("prompt name is required".into()));
    }
    if trimmed.chars().count() > MAX_NAME_LEN {
        return Err(AppError::InvalidInput(format!(
            "prompt name must be at most {MAX_NAME_LEN} characters"
        )));
    }
    Ok(trimmed.to_string())
}

pub fn validate_content(content: &str) -> AppResult<String> {
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("prompt content is required".into()));
    }
    if trimmed.len() > MAX_CONTENT_BYTES {
        return Err(AppError::InvalidInput(format!(
            "prompt content is too long (max {MAX_CONTENT_BYTES} bytes)"
        )));
    }
    Ok(trimmed.to_string())
}

#[cfg(test)]
#[path = "../__tests__/domain_prompt.rs"]
mod tests;
