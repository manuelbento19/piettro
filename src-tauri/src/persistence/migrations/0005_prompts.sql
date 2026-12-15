-- Global prompt vault: reusable instruction snippets that can be selected on
-- any agent terminal and composed into the role document at launch.
CREATE TABLE IF NOT EXISTS prompts (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    content    TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
