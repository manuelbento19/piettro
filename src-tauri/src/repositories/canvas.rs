use std::sync::Arc;

use rusqlite::{Connection, params};

use crate::domain::canvas::{self, CanvasData};
use crate::domain::edge::CanvasEdge;
use crate::domain::node::CanvasNode;
use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::repositories::{edge, node};
use crate::utils::now_iso;

#[derive(Clone)]
pub struct CanvasRepo {
    db: Arc<Db>,
}

impl CanvasRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    /// Load a workspace's canvas, verifying the workspace exists.
    pub fn load(&self, workspace_id: &str) -> AppResult<CanvasData> {
        validate_id(workspace_id, "workspace id")?;
        self.db.with_conn(|conn| {
            ensure_workspace(conn, workspace_id)?;
            Ok(CanvasData {
                nodes: node::list(conn, workspace_id)?,
                edges: edge::list(conn, workspace_id)?,
            })
        })
    }

    /// Replace a workspace's entire canvas in a single transaction.
    ///
    /// A whole-canvas replace keeps the client authoritative and the write
    /// atomic; at MVP canvas sizes this is simpler and safer than per-node
    /// diffing.
    pub fn save(
        &self,
        workspace_id: &str,
        nodes: &[CanvasNode],
        edges: &[CanvasEdge],
    ) -> AppResult<()> {
        validate_id(workspace_id, "workspace id")?;
        canvas::validate(nodes, edges)?;
        self.db.with_conn(|conn| {
            ensure_workspace(conn, workspace_id)?;
            let now = now_iso()?;
            let tx = conn.unchecked_transaction()?;
            edge::delete_all(&tx, workspace_id)?;
            node::delete_all(&tx, workspace_id)?;
            node::insert(&tx, workspace_id, nodes, &now)?;
            edge::insert(&tx, workspace_id, edges, &now)?;
            touch_updated(&tx, workspace_id, &now)?;
            tx.commit()?;
            Ok(())
        })
    }
}

fn ensure_workspace(conn: &Connection, workspace_id: &str) -> AppResult<()> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM workspaces WHERE id = ?1",
        params![workspace_id],
        |row| row.get(0),
    )?;
    if count == 0 {
        return Err(AppError::NotFound("workspace not found".into()));
    }
    Ok(())
}

fn touch_updated(conn: &Connection, workspace_id: &str, now: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE workspaces SET updated_at = ?1 WHERE id = ?2",
        params![now, workspace_id],
    )?;
    Ok(())
}

#[cfg(test)]
#[path = "../__tests__/repositories_canvas.rs"]
mod tests;
