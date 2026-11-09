use crate::errors::{AppError, AppResult};

const MAX_ID_LEN: usize = 128;

pub fn validate_id(id: &str, label: &str) -> AppResult<()> {
    if id.trim().is_empty() {
        return Err(AppError::InvalidInput(format!("{label} is required")));
    }
    if id.chars().count() > MAX_ID_LEN {
        return Err(AppError::InvalidInput(format!(
            "{label} must be at most {MAX_ID_LEN} characters"
        )));
    }
    Ok(())
}
