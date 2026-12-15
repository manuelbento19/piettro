use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::domain::prompt::{self, PromptEntry};
use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::utils::now_iso;
use crate::utils::uuid::generate_uuid;

const COLUMNS: &str = "id, name, content, created_at, updated_at";

#[derive(Clone)]
pub struct PromptRepo {
    db: Arc<Db>,
}

impl PromptRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    pub fn list(&self) -> AppResult<Vec<PromptEntry>> {
        self.db.with_conn(list)
    }

    pub fn create(&self, name: String, content: String) -> AppResult<PromptEntry> {
        let name = prompt::validate_name(&name)?;
        let content = prompt::validate_content(&content)?;
        self.db.with_conn(|conn| create(conn, &name, &content))
    }

    pub fn update(&self, id: String, name: String, content: String) -> AppResult<PromptEntry> {
        validate_id(&id, "prompt id")?;
        let name = prompt::validate_name(&name)?;
        let content = prompt::validate_content(&content)?;
        self.db.with_conn(|conn| update(conn, &id, &name, &content))
    }

    pub fn delete(&self, id: String) -> AppResult<()> {
        validate_id(&id, "prompt id")?;
        self.db.with_conn(|conn| delete(conn, &id))
    }
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<PromptEntry> {
    Ok(PromptEntry {
        id: row.get("id")?,
        name: row.get("name")?,
        content: row.get("content")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

fn list(conn: &Connection) -> AppResult<Vec<PromptEntry>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM prompts ORDER BY name COLLATE NOCASE ASC, id ASC"
    ))?;
    let rows = stmt.query_map([], map_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn get(conn: &Connection, id: &str) -> AppResult<PromptEntry> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM prompts WHERE id = ?1"),
        params![id],
        map_row,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("prompt '{id}'")))
}

fn create(conn: &Connection, name: &str, content: &str) -> AppResult<PromptEntry> {
    let id = generate_uuid();
    let now = now_iso()?;
    conn.execute(
        "INSERT INTO prompts (id, name, content, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, name, content, now],
    )?;
    get(conn, &id)
}

fn update(conn: &Connection, id: &str, name: &str, content: &str) -> AppResult<PromptEntry> {
    let changed = conn.execute(
        "UPDATE prompts SET name = ?2, content = ?3, updated_at = ?4
             WHERE id = ?1",
        params![id, name, content, now_iso()?],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("prompt '{id}'")));
    }
    get(conn, id)
}

fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let changed = conn.execute("DELETE FROM prompts WHERE id = ?1", params![id])?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("prompt '{id}'")));
    }
    Ok(())
}

#[cfg(test)]
#[path = "../__tests__/repositories_prompt.rs"]
mod tests;
