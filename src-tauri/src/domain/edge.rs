use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::domain::validation::validate_id;
use crate::errors::{AppError, AppResult};

/// Bounds on a single canvas snapshot, to keep a malformed or hostile payload
/// from exhausting memory or the database.
const MAX_EDGES: usize = 20_000;

/// A directed connection between two canvas nodes.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasEdge {
    pub id: String,
    pub source_id: String,
    pub target_id: String,
    #[serde(default)]
    pub source_handle: Option<String>,
    #[serde(default)]
    pub target_handle: Option<String>,
}

/// Validate every edge against the set of ids produced by node validation.
pub fn validate(edges: &[CanvasEdge], node_ids: &HashSet<&str>) -> AppResult<()> {
    if edges.len() > MAX_EDGES {
        return Err(AppError::InvalidInput(format!(
            "a canvas may contain at most {MAX_EDGES} edges"
        )));
    }

    let mut edge_ids: HashSet<&str> = HashSet::with_capacity(edges.len());
    for edge in edges {
        validate_id(&edge.id, "edge id")?;
        if !node_ids.contains(edge.source_id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "edge '{}' references unknown source node '{}'",
                edge.id, edge.source_id
            )));
        }
        if !node_ids.contains(edge.target_id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "edge '{}' references unknown target node '{}'",
                edge.id, edge.target_id
            )));
        }
        if !edge_ids.insert(edge.id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "duplicate edge id '{}'",
                edge.id
            )));
        }
    }

    Ok(())
}
