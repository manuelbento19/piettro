use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

pub fn migrations() -> Migrations<'static> {
    Migrations::new(vec![
        M::up(include_str!("migrations/0001_init.sql")),
        M::up(include_str!("migrations/0002_canvas.sql")),
        M::up(include_str!("migrations/0003_agent_presets.sql")),
        M::up(include_str!("migrations/0004_app_settings.sql")),
    ])
}

pub fn apply(conn: &mut Connection) -> Result<(), rusqlite_migration::Error> {
    migrations().to_latest(conn)
}

#[cfg(test)]
mod tests {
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
}
