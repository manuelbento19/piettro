use std::collections::{HashMap, HashSet};

use piettro_control::ControlError;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::invalid_input;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GraphEdge {
    pub id: String,
    pub source: String,
    pub target: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub source_handle: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target_handle: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reconciliation {
    pub edges: Vec<GraphEdge>,
    pub added: usize,
    pub removed: usize,
}

pub type GraphCache = HashMap<String, Vec<GraphEdge>>;

pub fn reconcile(
    cache: &mut GraphCache,
    workspace_id: &str,
    nodes: &[Value],
    values: &[Value],
) -> Result<Reconciliation, ControlError> {
    let mut kinds = HashMap::new();
    for node in nodes {
        let Some(id) = node.get("id").and_then(Value::as_str) else {
            continue;
        };
        let kind = node.get("type").and_then(Value::as_str).unwrap_or_default();
        kinds.insert(id.to_string(), kind.to_string());
    }

    let mut edges = Vec::with_capacity(values.len());
    let mut ids = HashSet::new();
    let mut pairs = HashSet::new();
    for value in values {
        let edge: GraphEdge = serde_json::from_value(value.clone())
            .map_err(|_| invalid_input("the canvas returned an invalid edge"))?;
        validate_shape(&edge)?;
        if !ids.insert(edge.id.clone()) {
            return Err(invalid_input("duplicate edge id in the canvas snapshot"));
        }
        if !is_connectable(&kinds, &edge.source) || !is_connectable(&kinds, &edge.target) {
            return Err(invalid_input("edge endpoints must be agents or terminals"));
        }
        if !pairs.insert((edge.source.clone(), edge.target.clone())) {
            return Err(invalid_input("duplicate edge in the canvas snapshot"));
        }
        edges.push(edge);
    }
    edges.sort_by(|left, right| left.id.cmp(&right.id));

    let previous = cache.get(workspace_id);
    let first_seen = previous.is_none();
    let previous_ids: HashSet<String> = previous
        .map(|items| items.iter().map(|edge| edge.id.clone()).collect())
        .unwrap_or_default();
    let next_ids: HashSet<String> = edges.iter().map(|edge| edge.id.clone()).collect();
    let reconciliation = if first_seen {
        Reconciliation {
            edges: edges.clone(),
            added: 0,
            removed: 0,
        }
    } else {
        Reconciliation {
            edges: edges.clone(),
            added: next_ids.difference(&previous_ids).count(),
            removed: previous_ids.difference(&next_ids).count(),
        }
    };

    cache.insert(workspace_id.to_string(), edges);
    Ok(reconciliation)
}

pub fn insert(
    cache: &mut GraphCache,
    workspace_id: &str,
    edge: GraphEdge,
) -> Result<(), ControlError> {
    validate_shape(&edge)?;
    let edges = cache.entry(workspace_id.to_string()).or_default();
    if edges.iter().any(|current| {
        current.id == edge.id || (current.source == edge.source && current.target == edge.target)
    }) {
        return Err(invalid_input("the edge already exists"));
    }
    edges.push(edge);
    edges.sort_by(|left, right| left.id.cmp(&right.id));
    Ok(())
}

pub fn remove(cache: &mut GraphCache, workspace_id: &str, edge_id: &str) -> bool {
    let Some(edges) = cache.get_mut(workspace_id) else {
        return false;
    };
    let before = edges.len();
    edges.retain(|edge| edge.id != edge_id);
    edges.len() != before
}

pub fn is_connected(cache: &GraphCache, workspace_id: &str, source: &str, target: &str) -> bool {
    cache.get(workspace_id).is_some_and(|edges| {
        edges.iter().any(|edge| {
            (edge.source == source && edge.target == target)
                || (edge.source == target && edge.target == source)
        })
    })
}

fn validate_shape(edge: &GraphEdge) -> Result<(), ControlError> {
    if edge.id.trim().is_empty() || edge.source.trim().is_empty() || edge.target.trim().is_empty() {
        return Err(invalid_input("edge id, source and target are required"));
    }
    if edge.source == edge.target {
        return Err(invalid_input("an edge cannot connect a node to itself"));
    }
    Ok(())
}

fn is_connectable(kinds: &HashMap<String, String>, id: &str) -> bool {
    kinds
        .get(id)
        .is_some_and(|kind| matches!(kind.as_str(), "agent" | "terminal"))
}

#[cfg(test)]
#[path = "../__tests__/control_graph.rs"]
mod tests;
