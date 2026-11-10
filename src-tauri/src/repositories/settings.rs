use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, params};
use serde_json::Value;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::errors::{AppError, AppResult};
use crate::persistence::Db;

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
        .optional()
        .map_err(db_err)?;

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
    )
    .map_err(db_err)?;
    Ok(())
}

fn now_iso() -> AppResult<String> {
    OffsetDateTime::now_utc()
        .format(&Rfc3339)
        .map_err(|e| AppError::Db(e.to_string()))
}

fn db_err(e: rusqlite::Error) -> AppError {
    AppError::Db(e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn setup() -> SettingsRepo {
        SettingsRepo::new(Db::open_in_memory().expect("in-memory db"))
    }

    #[test]
    fn missing_keys_return_none() {
        assert_eq!(setup().get("theme").unwrap(), None);
    }

    #[test]
    fn values_are_upserted() {
        let repo = setup();
        repo.set("theme", &json!("dark")).unwrap();
        assert_eq!(repo.get("theme").unwrap(), Some(json!("dark")));

        repo.set("theme", &json!("light")).unwrap();
        assert_eq!(repo.get("theme").unwrap(), Some(json!("light")));
    }

    #[test]
    fn values_can_be_any_json_type() {
        let repo = setup();
        repo.set("count", &json!(3)).unwrap();
        repo.set("lastWorkspace", &json!(null)).unwrap();
        repo.set("window", &json!({ "x": 1, "y": 2 })).unwrap();

        assert_eq!(repo.get("count").unwrap(), Some(json!(3)));
        assert_eq!(repo.get("lastWorkspace").unwrap(), Some(json!(null)));
        assert_eq!(repo.get("window").unwrap(), Some(json!({ "x": 1, "y": 2 })));
    }
}
