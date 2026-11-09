use serde::Serialize;

use crate::domain::{edge, node};
use crate::errors::AppResult;

/// The complete persisted state of a workspace's canvas.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CanvasData {
    pub nodes: Vec<node::CanvasNode>,
    pub edges: Vec<edge::CanvasEdge>,
}

/// Validate a canvas snapshot by delegating to the node and edge validators.
pub fn validate(nodes: &[node::CanvasNode], edges: &[edge::CanvasEdge]) -> AppResult<()> {
    let node_ids = node::validate(nodes)?;
    edge::validate(edges, &node_ids)
}
