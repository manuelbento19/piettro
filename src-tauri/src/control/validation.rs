use piettro_control::ControlError;
use piettro_control::protocol::{CreateTerminalParams, MAX_MESSAGE_BYTES};
use serde_json::Value;

use super::invalid_input;
use crate::domain::agent_preset::validate_provider;
use crate::errors::AppError;

pub(super) const MAX_NAME_LEN: usize = 80;

pub(super) fn validated_create_params(params: &Value) -> Result<CreateTerminalParams, AppError> {
    let params: CreateTerminalParams = serde_json::from_value(params.clone())
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;

    let provider = params
        .provider
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(validate_provider)
        .transpose()?;
    let name = validate_text("name", params.name.as_deref(), MAX_NAME_LEN)?;

    Ok(CreateTerminalParams { provider, name })
}

fn validate_text(field: &str, value: Option<&str>, max: usize) -> Result<Option<String>, AppError> {
    normalized_text(field, value, max, true).map_err(AppError::InvalidInput)
}

pub(super) fn validate_note_text(
    field: &str,
    value: Option<&str>,
    max_chars: usize,
) -> Result<Option<String>, ControlError> {
    normalized_text(field, value, max_chars, false).map_err(invalid_input)
}

pub(super) fn validate_note_bytes(
    field: &str,
    value: &str,
    max: usize,
) -> Result<(), ControlError> {
    if value.len() > max {
        return Err(invalid_input(format!(
            "{field} must be at most {max} bytes"
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(invalid_input(format!(
            "{field} must not contain control characters"
        )));
    }
    Ok(())
}

pub(super) fn required_session_id(
    value: Option<&str>,
    missing: &str,
) -> Result<String, ControlError> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .ok_or_else(|| invalid_input(missing))
}

pub(super) fn validated_message(message: &str) -> Result<String, ControlError> {
    if message.trim().is_empty() {
        return Err(invalid_input("message must not be empty"));
    }
    if message.len() > MAX_MESSAGE_BYTES {
        return Err(invalid_input(format!(
            "message must be at most {MAX_MESSAGE_BYTES} bytes"
        )));
    }
    if message
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(invalid_input("message must not contain control characters"));
    }
    Ok(message.to_string())
}

fn normalized_text(
    field: &str,
    value: Option<&str>,
    max_chars: usize,
    allow_line_controls: bool,
) -> Result<Option<String>, String> {
    let Some(value) = value else {
        return Ok(None);
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > max_chars {
        return Err(format!("{field} must be at most {max_chars} characters"));
    }
    if trimmed.chars().any(|character| {
        character.is_control() && !(allow_line_controls && matches!(character, '\n' | '\r' | '\t'))
    }) {
        return Err(format!("{field} must not contain control characters"));
    }
    Ok(Some(trimmed.to_string()))
}

pub(super) fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }

    let mut difference = 0u8;
    for (left, right) in left.iter().zip(right) {
        difference |= left ^ right;
    }
    difference == 0
}
