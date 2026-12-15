use rusqlite::Connection;
use rusqlite_migration::{M, Migrations};

pub fn migrations() -> Migrations<'static> {
    Migrations::new(vec![
        M::up(include_str!("migrations/0001_init.sql")),
        M::up(include_str!("migrations/0002_canvas.sql")),
        M::up(include_str!("migrations/0003_agent_presets.sql")),
        M::up(include_str!("migrations/0004_app_settings.sql")),
        M::up(include_str!("migrations/0005_prompts.sql")),
        M::up(include_str!("migrations/0006_seed_prompts.sql")),
        M::up(include_str!("migrations/0007_update_master_prompts.sql")),
    ])
}

pub fn apply(conn: &mut Connection) -> Result<(), rusqlite_migration::Error> {
    migrations().to_latest(conn)
}

#[cfg(test)]
#[path = "../__tests__/persistence_migrations.rs"]
mod tests;
