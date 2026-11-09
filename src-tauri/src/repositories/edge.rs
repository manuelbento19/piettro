use rusqlite::{Connection, params};

use crate::domain::edge::CanvasEdge;
use crate::errors::{AppError, AppResult};

/// Load every edge of a workspace in deterministic order.
pub fn list(conn: &Connection, workspace_id: &str) -> AppResult<Vec<CanvasEdge>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, source_id, target_id, source_handle, target_handle
             FROM edges WHERE workspace_id = ?1 ORDER BY id ASC",
        )
        .map_err(db_err)?;
    let rows = stmt
        .query_map(params![workspace_id], |row| {
            Ok(CanvasEdge {
                id: row.get("id")?,
                source_id: row.get("source_id")?,
                target_id: row.get("target_id")?,
                source_handle: row.get("source_handle")?,
                target_handle: row.get("target_handle")?,
            })
        })
        .map_err(db_err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(db_err)
}

/// Insert edges for a workspace; callers own the surrounding transaction.
pub fn insert(
    conn: &Connection,
    workspace_id: &str,
    edges: &[CanvasEdge],
    now: &str,
) -> AppResult<()> {
    let mut stmt = conn
        .prepare(
            "INSERT INTO edges
                (id, workspace_id, source_id, target_id, source_handle, target_handle, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )
        .map_err(db_err)?;
    for edge in edges {
        stmt.execute(params![
            edge.id,
            workspace_id,
            edge.source_id,
            edge.target_id,
            edge.source_handle,
            edge.target_handle,
            now,
        ])
        .map_err(db_err)?;
    }
    Ok(())
}

/// Remove every edge belonging to a workspace.
pub fn delete_all(conn: &Connection, workspace_id: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM edges WHERE workspace_id = ?1",
        params![workspace_id],
    )
    .map_err(db_err)?;
    Ok(())
}

fn db_err(e: rusqlite::Error) -> AppError {
    AppError::Db(e.to_string())
}
