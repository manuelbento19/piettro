use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("terminal session not found: {0}")]
    SessionNotFound(String),
    #[error("failed to spawn process: {0}")]
    Spawn(String),
    #[error("failed to write to terminal: {0}")]
    Write(String),
    #[error("failed to resize terminal: {0}")]
    Resize(String),
    #[error("agent provider '{0}' is not installed or not on PATH")]
    ProviderNotInstalled(String),
    #[error("{0}")]
    Db(String),
    #[error("{0}")]
    InvalidInput(String),
    #[error("{0}")]
    NotFound(String),
    #[error("{0}")]
    Io(#[from] std::io::Error),
    #[error("{0}")]
    Json(#[from] serde_json::Error),
    #[error("{0}")]
    Git(String),
}

#[derive(Serialize)]
struct ErrorPayload {
    code: &'static str,
    message: String,
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            AppError::SessionNotFound(_) => "session_not_found",
            AppError::Spawn(_) => "spawn_failed",
            AppError::Write(_) => "write_failed",
            AppError::Resize(_) => "resize_failed",
            AppError::ProviderNotInstalled(_) => "provider_not_installed",
            AppError::Db(_) => "db_error",
            AppError::InvalidInput(_) => "invalid_input",
            AppError::NotFound(_) => "not_found",
            AppError::Io(_) => "io_error",
            AppError::Json(_) => "json_error",
            AppError::Git(_) => "git_error",
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> std::result::Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        ErrorPayload {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

pub type AppResult<T> = std::result::Result<T, AppError>;

impl From<rusqlite::Error> for AppError {
    fn from(error: rusqlite::Error) -> Self {
        AppError::Db(error.to_string())
    }
}

impl From<rusqlite_migration::Error> for AppError {
    fn from(error: rusqlite_migration::Error) -> Self {
        AppError::Db(error.to_string())
    }
}
