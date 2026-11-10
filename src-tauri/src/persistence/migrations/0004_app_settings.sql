-- Small key/value store for app preferences that do not deserve their own
-- table (last opened workspace, UI state, future feature flags).
CREATE TABLE IF NOT EXISTS app_settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
