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
            .map_err(AppError::from)
        })
        .unwrap();

    let presets = repo.list().unwrap();
    assert_eq!(presets.len(), 1);
    assert!(presets[0].config.model.is_none());
    assert!(presets[0].config.agent.is_none());
}
