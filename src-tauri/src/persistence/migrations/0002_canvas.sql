-- Canvas persistence: a workspace owns its nodes and edges, and deleting a
-- workspace cascades to both. Node-specific payloads live in a JSON `data`
-- column so new node kinds can ship without schema migrations; the columns the
-- canvas queries directly (kind, position, size, stacking) are real columns.

CREATE TABLE IF NOT EXISTS nodes (
    id           TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    kind         TEXT NOT NULL,
    title        TEXT,
    position_x   REAL NOT NULL DEFAULT 0,
    position_y   REAL NOT NULL DEFAULT 0,
    width        REAL,
    height       REAL,
    z_index      INTEGER NOT NULL DEFAULT 0,
    data         TEXT NOT NULL DEFAULT '{}',
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_nodes_workspace ON nodes (workspace_id);
CREATE INDEX IF NOT EXISTS idx_nodes_workspace_z ON nodes (workspace_id, z_index);

CREATE TABLE IF NOT EXISTS edges (
    id            TEXT PRIMARY KEY,
    workspace_id  TEXT NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
    source_id     TEXT NOT NULL,
    target_id     TEXT NOT NULL,
    source_handle TEXT,
    target_handle TEXT,
    created_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_edges_workspace ON edges (workspace_id);
