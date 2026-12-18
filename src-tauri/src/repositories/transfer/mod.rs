mod export;
mod file;
mod import;

use std::path::Path;
use std::sync::Arc;

use crate::domain::validation::validate_id;
use crate::domain::workspace::{Workspace, WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::{self, MAX_FILE_BYTES};
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::utils::generate_uuid;

#[derive(Clone)]
pub struct TransferRepo {
    db: Arc<Db>,
}

impl TransferRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    /// Export a workspace as a pretty-printed JSON `.piettro` file. Presets and
    /// prompts are included only when a canvas node references them. Returns the
    /// final path, with a `.piettro` extension ensured.
    pub fn export(&self, workspace_id: &str, path: &Path) -> AppResult<String> {
        validate_id(workspace_id, "workspace id")?;
        let file = self
            .db
            .with_conn(|conn| export::build_export_file(conn, workspace_id))?;
        let bytes = serde_json::to_vec_pretty(&file)?;
        if bytes.len() > MAX_FILE_BYTES {
            return Err(AppError::InvalidInput(format!(
                "workspace is too large to export (max {} MB)",
                MAX_FILE_BYTES / (1024 * 1024)
            )));
        }

        let final_path = file::ensure_piettro_extension(path);
        file::write_atomic(&final_path, &bytes)?;
        Ok(final_path.to_string_lossy().into_owned())
    }

    /// Read and validate a `.piettro` file without touching the database.
    pub fn inspect(path: &Path) -> AppResult<workspace_transfer::WorkspaceFileSummary> {
        let file = file::read_workspace_file(path)?;
        Ok(workspace_transfer::summary(&file))
    }

    /// Import a `.piettro` file as a brand new workspace.
    ///
    /// Every workspace, node and edge id is regenerated and all references are
    /// remapped, because those ids are global primary keys. Referenced presets
    /// and prompts are reused when an identical entry already exists, otherwise
    /// they are created. The whole import runs in one transaction.
    pub fn import(
        &self,
        path: &Path,
        project_path: String,
        name: Option<String>,
        icon: Option<WorkspaceIcon>,
        color: Option<WorkspaceColor>,
    ) -> AppResult<Workspace> {
        let file = file::read_workspace_file(path)?;

        let project_path = project_path.trim().to_string();
        if project_path.is_empty() {
            return Err(AppError::InvalidInput("project folder is required".into()));
        }
        if !Path::new(&project_path).is_dir() {
            return Err(AppError::InvalidInput(format!(
                "project directory does not exist: {project_path}"
            )));
        }

        let final_name = match name {
            Some(name) if !name.trim().is_empty() => {
                workspace_transfer::validate_workspace_name(&name)?
            }
            _ => workspace_transfer::validate_workspace_name(&file.workspace.name)?,
        };
        let icon = icon.or(file.workspace.icon);
        let color = color.or(file.workspace.color);
        let workspace_id = generate_uuid();

        self.db.with_conn(|conn| {
            import::import_workspace(
                conn,
                &file,
                &workspace_id,
                &final_name,
                &project_path,
                icon,
                color,
            )
        })
    }
}

#[cfg(test)]
#[path = "../../__tests__/repositories_transfer.rs"]
mod tests;
