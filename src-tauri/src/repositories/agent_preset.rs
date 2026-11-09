use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, Row, params};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use crate::domain::agent_preset::{self, AgentLaunchConfig, AgentPreset};
use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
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
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {COLUMNS} FROM agent_presets ORDER BY name COLLATE NOCASE ASC, id ASC"
        ))
        .map_err(db_err)?;
    let rows = stmt.query_map([], map_row).map_err(db_err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(db_err)
}

fn get(conn: &Connection, id: &str) -> AppResult<AgentPreset> {
    conn.query_row(
        &format!("SELECT {COLUMNS} FROM agent_presets WHERE id = ?1"),
        params![id],
        map_row,
    )
    .optional()
    .map_err(db_err)?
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
    )
    .map_err(db_err)?;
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
    let changed = conn
        .execute(
            "UPDATE agent_presets SET name = ?2, provider = ?3, config = ?4, updated_at = ?5
             WHERE id = ?1",
            params![id, name, provider, config_json, now_iso()?],
        )
        .map_err(db_err)?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("agent preset '{id}'")));
    }
    get(conn, id)
}

fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let changed = conn
        .execute("DELETE FROM agent_presets WHERE id = ?1", params![id])
        .map_err(db_err)?;
    if changed == 0 {
        return Err(AppError::NotFound(format!("agent preset '{id}'")));
    }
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

    fn setup() -> AgentPresetRepo {
        AgentPresetRepo::new(Db::open_in_memory().expect("in-memory db"))
    }

    fn config() -> AgentLaunchConfig {
        AgentLaunchConfig {
            model: Some("anthropic/claude-sonnet-4".into()),
            agent: Some("build".into()),
        }
    }

    #[test]
    fn create_list_roundtrip() {
        let repo = setup();
        let preset = repo
            .create("  Default  ".into(), "opencode".into(), config())
            .expect("create");

        assert_eq!(preset.name, "Default");
        assert_eq!(preset.provider, "opencode");
        assert_eq!(
            preset.config.model.as_deref(),
            Some("anthropic/claude-sonnet-4")
        );
        assert_eq!(repo.list().unwrap().len(), 1);
    }

    #[test]
    fn list_orders_by_name_case_insensitively() {
        let repo = setup();
        repo.create("beta".into(), "opencode".into(), config())
            .unwrap();
        repo.create("alpha".into(), "claude".into(), config())
            .unwrap();
        repo.create("Charlie".into(), "codex".into(), config())
            .unwrap();

        let names: Vec<String> = repo.list().unwrap().into_iter().map(|p| p.name).collect();
        assert_eq!(names, ["alpha", "beta", "Charlie"]);
    }

    #[test]
    fn update_changes_fields() {
        let repo = setup();
        let preset = repo
            .create("Default".into(), "opencode".into(), config())
            .unwrap();

        let updated = repo
            .update(
                preset.id.clone(),
                "Renamed".into(),
                "claude".into(),
                AgentLaunchConfig::default(),
            )
            .unwrap();

        assert_eq!(updated.id, preset.id);
        assert_eq!(updated.name, "Renamed");
        assert_eq!(updated.provider, "claude");
        assert!(updated.config.model.is_none());
    }

    #[test]
    fn delete_removes_and_missing_is_not_found() {
        let repo = setup();
        let preset = repo
            .create("Default".into(), "opencode".into(), config())
            .unwrap();

        repo.delete(preset.id.clone()).unwrap();
        assert!(repo.list().unwrap().is_empty());
        assert_eq!(repo.delete(preset.id).unwrap_err().code(), "not_found");
        assert_eq!(
            repo.update(
                "missing".into(),
                "x".into(),
                "opencode".into(),
                AgentLaunchConfig::default(),
            )
            .unwrap_err()
            .code(),
            "not_found"
        );
    }

    #[test]
    fn create_rejects_invalid_input() {
        let repo = setup();
        assert_eq!(
            repo.create("  ".into(), "opencode".into(), config())
                .unwrap_err()
                .code(),
            "invalid_input"
        );
        assert_eq!(
            repo.create("x".into(), "not-a-provider".into(), config())
                .unwrap_err()
                .code(),
            "invalid_input"
        );
        let unsafe_config = AgentLaunchConfig {
            model: Some("--auto".into()),
            agent: None,
        };
        assert_eq!(
            repo.create("x".into(), "opencode".into(), unsafe_config)
                .unwrap_err()
                .code(),
            "invalid_input"
        );
    }

    #[test]
    fn malformed_config_falls_back_to_empty() {
        let repo = setup();
        repo.db
            .with_conn(|conn| {
                conn.execute(
                    "INSERT INTO agent_presets (id, name, provider, config, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
                    params![
                        "p-1",
                        "Broken",
                        "opencode",
                        "not json",
                        "2026-01-01T00:00:00.000Z"
                    ],
                )
                .map_err(db_err)
            })
            .unwrap();

        let presets = repo.list().unwrap();
        assert_eq!(presets.len(), 1);
        assert!(presets[0].config.model.is_none());
        assert!(presets[0].config.agent.is_none());
    }
}
