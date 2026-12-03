use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, Row, params};

use crate::domain::agent_preset::{self, AgentLaunchConfig, AgentPreset};
use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::utils::now_iso;
use crate::utils::uuid::generate_uuid;

const COLUMNS: &str = "id, name, provider, config, created_at, updated_at";

#[derive(Clone)]
pub struct AgentPresetRepo {
    db: Arc<Db>,
}

impl AgentPresetRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    pub fn list(&self) -> AppResult<Vec<AgentPreset>> {
        self.db.with_conn(list)
    }

    pub fn create(
        &self,
        name: String,
        provider: String,
        config: AgentLaunchConfig,
    ) -> AppResult<AgentPreset> {
        let name = agent_preset::validate_name(&name)?;
        let provider = agent_preset::validate_provider(&provider)?;
        let config = agent_preset::validate_config(&config)?;
        self.db
            .with_conn(|conn| create(conn, &name, &provider, &config))
    }

    pub fn update(
        &self,
        id: String,
        name: String,
        provider: String,
        config: AgentLaunchConfig,
    ) -> AppResult<AgentPreset> {
        validate_id(&id, "preset id")?;
        let name = agent_preset::validate_name(&name)?;
        let provider = agent_preset::validate_provider(&provider)?;
        let config = agent_preset::validate_config(&config)?;
        self.db
            .with_conn(|conn| update(conn, &id, &name, &provider, &config))
    }

    pub fn delete(&self, id: String) -> AppResult<()> {
        validate_id(&id, "preset id")?;
        self.db.with_conn(|conn| delete(conn, &id))
    }
}

fn map_row(row: &Row<'_>) -> rusqlite::Result<AgentPreset> {
    let config_json: String = row.get("config")?;
    // A malformed config must not break listing; fall back to an empty config.
    let config: AgentLaunchConfig = serde_json::from_str(&config_json).unwrap_or_default();
    Ok(AgentPreset {
        id: row.get("id")?,
        name: row.get("name")?,
        provider: row.get("provider")?,
        config,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

fn list(conn: &Connection) -> AppResult<Vec<AgentPreset>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {COLUMNS} FROM agent_presets ORDER BY name COLLATE NOCASE ASC, id ASC"
    ))?;
    let rows = stmt.query_map([], map_row)?;
    Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
}

fn get(conn: &Connection, id: &str) -> AppResult<AgentPreset> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM agent_presets WHERE id = ?1"),
        params![id],
        map_row,
    )
    .optional()?
    .ok_or_else(|| AppError::NotFound(format!("agent preset '{id}'")))
}

fn create(
    conn: &Connection,
    name: &str,
    provider: &str,
    config: &AgentLaunchConfig,
) -> AppResult<AgentPreset> {
    let id = generate_uuid();
    let now = now_iso()?;
    let config_json = serde_json::to_string(config)?;
    conn.execute(
        "INSERT INTO agent_presets (id, name, provider, config, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
        params![id, name, provider, config_json, now],
    )?;
    get(conn, &id)
}

fn update(
    conn: &Connection,
    id: &str,
    name: &str,
    provider: &str,
    config: &AgentLaunchConfig,
) -> AppResult<AgentPreset> {
    let config_json = serde_json::to_string(config)?;
    let changed = conn.execute(
        "UPDATE agent_presets SET name = ?2, provider = ?3, config = ?4, updated_at = ?5
             WHERE id = ?1",
        params![id, name, provider, config_json, now_iso()?],
    )?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("agent preset '{id}'")));
    }
    get(conn, id)
}

fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let changed = conn.execute("DELETE FROM agent_presets WHERE id = ?1", params![id])?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("agent preset '{id}'")));
    }
    Ok(())
}

#[cfg(test)]
#[path = "../__tests__/repositories_agent_preset.rs"]
mod tests;
