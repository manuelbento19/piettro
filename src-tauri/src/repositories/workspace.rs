use std::path::{Path, PathBuf};
use std::sync::Arc;

use rusqlite::params;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::domain::workspace::Workspace;
use crate::domain::workspace::{WorkspaceColor, WorkspaceIcon};
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::utils::uuid::generate_uuid;

#[derive(Clone)]
pub struct WorkspaceRepo {
    db: Arc<Db>,
}

impl WorkspaceRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    pub fn list(&self) -> AppResult<Vec<Workspace>> {
        self.db.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT id, name, project_path, viewport_x, viewport_y, viewport_zoom, created_at, updated_at, last_opened_at, icon, color FROM workspaces ORDER BY COALESCE(last_opened_at, updated_at) DESC, created_at DESC",
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            let rows = stmt
                .query_map([], |row| {
                    let icon: Option<String> = row.get(9)?;
                    let color: Option<String> = row.get(10)?;
                    Ok(Workspace {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        project_path: row.get(2)?,
                        viewport_x: row.get(3)?,
                        viewport_y: row.get(4)?,
                        viewport_zoom: row.get(5)?,
                        created_at: row.get(6)?,
                        updated_at: row.get(7)?,
                        last_opened_at: row.get(8)?,
                        icon: icon.and_then(|s| serde_json::from_str(&format!("\"{s}\"")).ok()),
                        color: color.and_then(|s| serde_json::from_str(&format!("\"{s}\"")).ok()),
                    })
                })
                .map_err(|e| AppError::Db(e.to_string()))?;
            let mut items = Vec::new();
            for row in rows {
                items.push(row.map_err(|e| AppError::Db(e.to_string()))?);
            }
            Ok(items)
        })
    }

    pub fn create(
        &self,
        name: String,
        project_path: String,
        icon: Option<WorkspaceIcon>,
        color: Option<WorkspaceColor>,
    ) -> AppResult<Workspace> {
        let path = Path::new(&project_path);
        if !path.is_dir() {
            return Err(AppError::InvalidInput(format!(
                "project directory does not exist: {}",
                project_path
            )));
        }

        let now = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|e| AppError::Db(e.to_string()))?;
        let id = generate_uuid();
        let icon_str = icon.map(|i| {
            serde_json::to_string(&i)
                .unwrap_or_default()
                .trim_matches('"')
                .to_string()
        });
        let color_str = color.map(|c| {
            serde_json::to_string(&c)
                .unwrap_or_default()
                .trim_matches('"')
                .to_string()
        });

        self.db.with_conn(|conn| {
            conn.execute(
                "INSERT INTO workspaces (id, name, project_path, viewport_x, viewport_y, viewport_zoom, created_at, updated_at, last_opened_at, icon, color) VALUES (?1, ?2, ?3, 0, 0, 1, ?4, ?4, ?4, ?5, ?6)",
                params![id, name, project_path, now, icon_str, color_str],
            )
            .map_err(|e| AppError::Db(e.to_string()))?;
            Ok(())
        })?;

        Ok(Workspace {
            id,
            name,
            project_path,
            viewport_x: 0.0,
            viewport_y: 0.0,
            viewport_zoom: 1.0,
            created_at: now.clone(),
            updated_at: now.clone(),
            last_opened_at: Some(now),
            icon,
            color,
        })
    }

    pub fn rename(&self, id: String, name: String) -> AppResult<Workspace> {
        let now = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|e| AppError::Db(e.to_string()))?;
        self.db.with_conn(|conn| {
            let affected = conn
                .execute(
                    "UPDATE workspaces SET name = ?1, updated_at = ?2 WHERE id = ?3",
                    params![name, now, id],
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            if affected == 0 {
                return Err(AppError::NotFound("workspace not found".into()));
            }
            Ok(())
        })?;
        self.get(id)
    }

    pub fn update(
        &self,
        id: String,
        name: String,
        icon: Option<WorkspaceIcon>,
        color: Option<WorkspaceColor>,
    ) -> AppResult<Workspace> {
        let now = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|e| AppError::Db(e.to_string()))?;
        let icon_str = icon.map(|i| {
            serde_json::to_string(&i)
                .unwrap_or_default()
                .trim_matches('"')
                .to_string()
        });
        let color_str = color.map(|c| {
            serde_json::to_string(&c)
                .unwrap_or_default()
                .trim_matches('"')
                .to_string()
        });
        self.db.with_conn(|conn| {
            let affected = conn
                .execute(
                    "UPDATE workspaces SET name = ?1, icon = ?2, color = ?3, updated_at = ?4 WHERE id = ?5",
                    params![name, icon_str, color_str, now, id],
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            if affected == 0 {
                return Err(AppError::NotFound("workspace not found".into()));
            }
            Ok(())
        })?;
        self.get(id)
    }

    pub fn open(&self, id: String) -> AppResult<Workspace> {
        let now = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|e| AppError::Db(e.to_string()))?;
        self.db.with_conn(|conn| {
            let affected = conn
                .execute(
                    "UPDATE workspaces SET last_opened_at = ?1, updated_at = ?1 WHERE id = ?2",
                    params![now, id],
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            if affected == 0 {
                return Err(AppError::NotFound("workspace not found".into()));
            }
            Ok(())
        })?;
        self.get(id)
    }

    pub fn set_viewport(&self, id: String, x: f64, y: f64, zoom: f64) -> AppResult<Workspace> {
        let now = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .map_err(|e| AppError::Db(e.to_string()))?;
        self.db.with_conn(|conn| {
            let affected = conn
                .execute(
                    "UPDATE workspaces SET viewport_x = ?1, viewport_y = ?2, viewport_zoom = ?3, updated_at = ?4 WHERE id = ?5",
                    params![x, y, zoom, now, id],
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            if affected == 0 {
                return Err(AppError::NotFound("workspace not found".into()));
            }
            Ok(())
        })?;
        self.get(id)
    }

    pub fn delete(&self, id: String) -> AppResult<()> {
        self.db.with_conn(|conn| {
            let affected = conn
                .execute("DELETE FROM workspaces WHERE id = ?1", params![id])
                .map_err(|e| AppError::Db(e.to_string()))?;
            if affected == 0 {
                return Err(AppError::NotFound("workspace not found".into()));
            }
            Ok(())
        })
    }

    pub fn path_for(&self, id: &str) -> AppResult<PathBuf> {
        self.db.with_conn(|conn| {
            conn.query_row(
                "SELECT project_path FROM workspaces WHERE id = ?1",
                [id],
                |row| row.get::<_, String>(0).map(PathBuf::from),
            )
            .map_err(|error| match error {
                rusqlite::Error::QueryReturnedNoRows => {
                    AppError::NotFound("workspace not found".into())
                }
                other => AppError::Db(other.to_string()),
            })
        })
    }

    fn get(&self, id: String) -> AppResult<Workspace> {
        self.db.with_conn(|conn| {
            let mut stmt = conn
                .prepare(
                    "SELECT id, name, project_path, viewport_x, viewport_y, viewport_zoom, created_at, updated_at, last_opened_at, icon, color FROM workspaces WHERE id = ?1",
                )
                .map_err(|e| AppError::Db(e.to_string()))?;
            stmt.query_row([&id], |row| {
                let icon: Option<String> = row.get(9)?;
                let color: Option<String> = row.get(10)?;
                Ok(Workspace {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    project_path: row.get(2)?,
                    viewport_x: row.get(3)?,
                    viewport_y: row.get(4)?,
                    viewport_zoom: row.get(5)?,
                    created_at: row.get(6)?,
                    updated_at: row.get(7)?,
                    last_opened_at: row.get(8)?,
                    icon: icon.and_then(|s| serde_json::from_str(&format!("\"{s}\"")).ok()),
                    color: color.and_then(|s| serde_json::from_str(&format!("\"{s}\"")).ok()),
                })
            })
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => AppError::NotFound("workspace not found".into()),
                other => AppError::Db(other.to_string()),
            })
        })
    }
}
