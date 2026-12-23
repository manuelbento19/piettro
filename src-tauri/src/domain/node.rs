use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};

/// Bounds on a single canvas snapshot, to keep a malformed or hostile payload
/// from exhausting memory or the database.
const MAX_NODES: usize = 10_000;
const MAX_TITLE_LEN: usize = 500;

/// The node kinds a client may create. A closed allowlist mirrors the terminal
/// `SessionKind` design: the frontend cannot invent arbitrary node types.
pub const ALLOWED_KINDS: [&str; 4] = ["agent", "terminal", "note", "browser"];

/// A canvas element within a workspace.
///
/// `kind`-specific configuration lives in `data`; the columns the canvas
/// queries directly (kind, position, size) are promoted to real fields.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasNode {
    pub id: String,
    pub kind: String,
    #[serde(default)]
    pub title: Option<String>,
    pub position_x: f64,
    pub position_y: f64,
    #[serde(default)]
    pub width: Option<f64>,
    #[serde(default)]
    pub height: Option<f64>,
    /// Stacking order; the node's index in the canvas array.
    #[serde(default)]
    pub z_index: i64,
    #[serde(default = "empty_object")]
    pub data: Value,
}

fn empty_object() -> Value {
    Value::Object(serde_json::Map::new())
}

/// Validate every node and return the set of node ids for edge validation.
pub fn validate(nodes: &[CanvasNode]) -> AppResult<HashSet<&str>> {
    if nodes.len() > MAX_NODES {
        return Err(AppError::InvalidInput(format!(
            "a canvas may contain at most {MAX_NODES} nodes"
        )));
    }

    let mut ids: HashSet<&str> = HashSet::with_capacity(nodes.len());
    for node in nodes {
        validate_id(&node.id, "node id")?;
        if !ALLOWED_KINDS.contains(&node.kind.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "unknown node kind '{}'",
                node.kind
            )));
        }
        if !node.position_x.is_finite() || !node.position_y.is_finite() {
            return Err(AppError::InvalidInput(
                "node position must be a finite number".into(),
            ));
        }
        if let Some(title) = &node.title
            && title.chars().count() > MAX_TITLE_LEN
        {
            return Err(AppError::InvalidInput(format!(
                "node title must be at most {MAX_TITLE_LEN} characters"
            )));
        }
        if !ids.insert(node.id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "duplicate node id '{}'",
                node.id
            )));
        }
    }

    Ok(ids)
}
