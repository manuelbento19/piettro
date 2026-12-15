use super::*;

#[test]
fn migrations_apply_from_empty_and_are_idempotent() {
    migrations().validate().expect("migrations should be valid");

    let mut conn = Connection::open_in_memory().expect("in-memory db");
    apply(&mut conn).expect("first run should apply");
    apply(&mut conn).expect("second run should be a no-op");

    for table in [
        "workspaces",
        "nodes",
        "edges",
        "agent_presets",
        "prompts",
        "app_settings",
    ] {
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name=?1",
                [table],
                |row| row.get(0),
            )
            .expect("schema query");
        assert_eq!(exists, 1, "table '{table}' should exist");
    }
}

#[test]
fn migrations_seed_orchestration_prompts() {
    let mut conn = Connection::open_in_memory().expect("in-memory db");
    apply(&mut conn).expect("migrations should apply");

    let mut stmt = conn
        .prepare("SELECT name FROM prompts WHERE id LIKE 'builtin-%' ORDER BY name")
        .expect("prompt query");
    let names = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .expect("prompt rows")
        .collect::<Result<Vec<_>, _>>()
        .expect("prompt names");

    assert_eq!(
        names,
        ["Bugfix & Review", "Master", "New Feature", "New Project"]
    );

    let invalid: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM prompts WHERE id LIKE 'builtin-%' AND (length(trim(name)) = 0 OR length(trim(content)) = 0 OR length(CAST(content AS BLOB)) > 8000)",
            [],
            |row| row.get(0),
        )
        .expect("prompt validation query");
    assert_eq!(invalid, 0, "seeded prompts should fit the vault limits");
}
