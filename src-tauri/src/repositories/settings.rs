use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, params};
use serde_json::Value;

use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::utils::now_iso;

#[derive(Clone)]
pub struct SettingsRepo {
    db: Arc<Db>,
}

impl SettingsRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    pub fn get(&self, key: &str) -> AppResult<Option<Value>> {
        self.db.with_conn(|conn| get(conn, key))
    }

    pub fn set(&self, key: &str, value: &Value) -> AppResult<()> {
        self.db.with_conn(|conn| set(conn, key, value))
    }
}

fn get(conn: &Connection, key: &str) -> AppResult<Option<Value>> {
    let raw = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            params![key],
            |row| row.get::<_, String>(0),
        )
        .optional()?;

    match raw {
        None => Ok(None),
        Some(raw) => serde_json::from_str(&raw)
            .map(Some)
            .map_err(|e| AppError::Db(format!("stored setting '{key}' is not valid JSON: {e}"))),
    }
}

fn set(conn: &Connection, key: &str, value: &Value) -> AppResult<()> {
    let raw = serde_json::to_string(value)?;
    conn.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![key, raw, now_iso()?],
    )?;
    Ok(())
}

#[cfg(test)]
#[path = "../__tests__/repositories_settings.rs"]
mod tests;
