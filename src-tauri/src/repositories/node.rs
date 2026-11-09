use rusqlite::{Connection, params};
use serde_json::Value;

use crate::domain::node::CanvasNode;
use crate::errors::{AppError, AppResult};

/// Load every node of a workspace in stacking order.
pub fn list(conn: &Connection, workspace_id: &str) -> AppResult<Vec<CanvasNode>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, kind, title, position_x, position_y, width, height, z_index, data
             FROM nodes WHERE workspace_id = ?1 ORDER BY z_index ASC, id ASC",
        )
        .map_err(db_err)?;
    let rows = stmt
        .query_map(params![workspace_id], |row| {
            let raw: String = row.get("data")?;
            Ok(CanvasNode {
                id: row.get("id")?,
                kind: row.get("kind")?,
                title: row.get("title")?,
                position_x: row.get("position_x")?,
                position_y: row.get("position_y")?,
                width: row.get("width")?,
                height: row.get("height")?,
                z_index: row.get("z_index")?,
                data: serde_json::from_str(&raw)
                    .unwrap_or_else(|_| Value::Object(Default::default())),
            })
        })
        .map_err(db_err)?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(db_err)
}

/// Insert nodes for a workspace; callers own the surrounding transaction.
pub fn insert(
    conn: &Connection,
    workspace_id: &str,
    nodes: &[CanvasNode],
    now: &str,
) -> AppResult<()> {
    let mut stmt = conn
        .prepare(
            "INSERT INTO nodes
                (id, workspace_id, kind, title, position_x, position_y, width, height, z_index,
                 data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)",
        )
        .map_err(db_err)?;
    for node in nodes {
        let data = serde_json::to_string(&node.data).unwrap_or_else(|_| "{}".to_string());
        stmt.execute(params![
            node.id,
            workspace_id,
            node.kind,
            node.title,
            node.position_x,
            node.position_y,
            node.width,
            node.height,
            node.z_index,
            data,
            now,
        ])
        .map_err(db_err)?;
    }
    Ok(())
}

/// Remove every node belonging to a workspace.
pub fn delete_all(conn: &Connection, workspace_id: &str) -> AppResult<()> {
    conn.execute(
        "DELETE FROM nodes WHERE workspace_id = ?1",
        params![workspace_id],
    )
    .map_err(db_err)?;
    Ok(())
}

fn db_err(e: rusqlite::Error) -> AppError {
    AppError::Db(e.to_string())
}
