use std::path::PathBuf;

use time::format_description::well_known::Rfc3339;

use crate::errors::{AppError, AppResult};

pub mod uuid;

pub(crate) fn now_iso() -> AppResult<String> {
    time::OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .map_err(|error| AppError::Db(error.to_string()))
}

pub(crate) fn home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .filter(|path| !path.as_os_str().is_empty())
}
