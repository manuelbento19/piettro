use std::io::Write;
use std::path::{Path, PathBuf};

use crate::domain::workspace_transfer::{self, MAX_FILE_BYTES, WorkspaceFile};
use crate::errors::{AppError, AppResult};

pub(super) fn read_workspace_file(path: &Path) -> AppResult<WorkspaceFile> {
    let metadata = std::fs::metadata(path)?;
    if !metadata.is_file() {
        return Err(AppError::InvalidInput(
            "workspace file is not a regular file".into(),
        ));
    }
    if metadata.len() as usize > MAX_FILE_BYTES {
        return Err(AppError::InvalidInput(format!(
            "workspace file is too large (max {} MB)",
            MAX_FILE_BYTES / (1024 * 1024)
        )));
    }

    let bytes = std::fs::read(path)?;
    if bytes.len() > MAX_FILE_BYTES {
        return Err(AppError::InvalidInput(format!(
            "workspace file is too large (max {} MB)",
            MAX_FILE_BYTES / (1024 * 1024)
        )));
    }

    let file: WorkspaceFile = serde_json::from_slice(&bytes)
        .map_err(|error| AppError::InvalidInput(format!("invalid workspace file: {error}")))?;
    workspace_transfer::validate(&file)?;
    Ok(file)
}

pub(super) fn ensure_piettro_extension(path: &Path) -> PathBuf {
    let has_extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("piettro"))
        .unwrap_or(false);
    if has_extension {
        path.to_path_buf()
    } else {
        let mut os = path.as_os_str().to_os_string();
        os.push(".piettro");
        PathBuf::from(os)
    }
}

pub(super) fn write_atomic(path: &Path, bytes: &[u8]) -> AppResult<()> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let mut temp = tempfile::Builder::new()
        .prefix(".piettro-")
        .tempfile_in(parent)?;
    temp.write_all(bytes)?;
    temp.flush()?;
    temp.persist(path).map_err(|error| error.error)?;
    Ok(())
}
