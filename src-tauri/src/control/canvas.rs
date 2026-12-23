use std::time::Duration;

use piettro_control::ControlError;
use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, CreateEdgeParams, DeleteEdgeParams,
    MAX_SESSIONS,
};
use serde_json::{Value, json};

use super::bridge::{Context, internal_error, lock};
use super::graph::{self, GraphEdge};
use super::validation::validated_create_params;
use super::{app_error_to_control, control_failure, workspace_mismatch_error};
use crate::terminal::{SessionKind, TerminalSpec};

const SNAPSHOT_EVENT: &str = "control:snapshot";
pub(super) const CREATE_TERMINAL_EVENT: &str = "control:create-terminal";
const CREATE_EDGE_EVENT: &str = "control:create-edge";
const DELETE_EDGE_EVENT: &str = "control:delete-edge";

pub(super) fn list_nodes(context: &Context, request: &ControlRequest) -> ControlResponse {
    list_nodes_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

pub(super) fn list_nodes_with<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    match list_nodes_result(context, request, emit) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn list_nodes_result<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> Result<Value, ControlError>
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let (nodes, _) = request_snapshot(context, request, emit)?;
    let mut result = Vec::with_capacity(nodes.len());
    for node in nodes {
        let mut node = node;
        if let Some(node_id) = node.get("id").and_then(Value::as_str)
            && let Some(session) = context.terminals.find_by_node(node_id)
            && let Some(object) = node.as_object_mut()
        {
            object.insert("sessionId".into(), json!(session.id));
        }
        result.push(node);
    }
    Ok(json!(result))
}

fn verify_workspace(value: &Value, expected: &str) -> Result<(), ControlError> {
    if value.get("workspaceId").and_then(Value::as_str) == Some(expected) {
        Ok(())
    } else {
        Err(workspace_mismatch_error())
    }
}

pub(super) fn request_snapshot<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> Result<(Vec<Value>, Vec<GraphEdge>), ControlError>
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let value = context.request_frontend_with(
        SNAPSHOT_EVENT,
        json!({ "workspaceId": request.workspace_id }),
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
        emit,
    )?;

    let workspace_id = value.get("workspaceId").and_then(Value::as_str);
    if workspace_id.is_none_or(str::is_empty) {
        return Err(ControlError {
            code: "no_workspace".into(),
            message: "no workspace is open".into(),
        });
    }
    if workspace_id != Some(request.workspace_id.as_str()) {
        return Err(workspace_mismatch_error());
    }

    let snapshot = value
        .get("snapshot")
        .ok_or_else(|| internal_error("the canvas snapshot is invalid"))?;
    let nodes = snapshot
        .get("nodes")
        .and_then(Value::as_array)
        .ok_or_else(|| internal_error("the canvas snapshot is invalid"))?
        .clone();
    let edges = snapshot
        .get("edges")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let reconciliation = {
        let mut graphs = lock(&context.graphs, "the graph cache is unavailable")?;
        graph::reconcile(&mut graphs, &request.workspace_id, &nodes, &edges)?
    };
    if reconciliation.added > 0 || reconciliation.removed > 0 {
        log::info!(
            "reconciled graph for {}: +{} -{}",
            request.workspace_id,
            reconciliation.added,
            reconciliation.removed
        );
    }

    Ok((nodes, reconciliation.edges))
}

pub(super) fn create_terminal(context: &Context, request: &ControlRequest) -> ControlResponse {
    create_terminal_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

pub(super) fn create_terminal_with<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    match create_terminal_result(context, request, emit) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn create_terminal_result<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> Result<Value, ControlError>
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let params = validated_create_params(&request.params).map_err(app_error_to_control)?;

    if context.terminals.list().len() >= MAX_SESSIONS {
        return Err(ControlError {
            code: "limit_exceeded".into(),
            message: format!("at most {MAX_SESSIONS} sessions can run at once"),
        });
    }

    let provider = params.provider.clone();
    let payload = json!({
        "params": {
            "provider": provider,
            "name": params.name,
        },
        "workspaceId": request.workspace_id,
    });
    let value = context.request_frontend_with(
        CREATE_TERMINAL_EVENT,
        payload,
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
        emit,
    )?;
    verify_workspace(&value, &request.workspace_id)?;

    let node_id = value
        .get("nodeId")
        .and_then(Value::as_str)
        .ok_or_else(|| internal_error("the canvas returned an invalid node id"))?;
    let cwd = context
        .workspaces
        .path_for(&request.workspace_id)
        .map_err(app_error_to_control)?;
    let spec = TerminalSpec {
        kind: if provider.is_some() {
            SessionKind::Agent
        } else {
            SessionKind::Shell
        },
        provider: provider.clone(),
        config: None,
        role: None,
        cwd: Some(cwd.to_string_lossy().into_owned()),
        node_id: Some(node_id.to_string()),
        workspace_id: Some(request.workspace_id.clone()),
        cols: 80,
        rows: 24,
    };
    let session = context
        .terminals
        .start(&spec, std::sync::Arc::new(()))
        .map_err(app_error_to_control)?;
    if session.kind == SessionKind::Agent.as_str() {
        context.emit_analytics(
            "agent_session_created",
            json!({
                "provider": provider.unwrap_or_else(|| "unknown".into()),
                "source": "control",
            }),
        );
    }

    Ok(json!({ "nodeId": node_id, "sessionId": session.id }))
}

pub(super) fn list_edges(context: &Context, request: &ControlRequest) -> ControlResponse {
    match list_edges_result(context, request) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn list_edges_result(context: &Context, request: &ControlRequest) -> Result<Value, ControlError> {
    let (_, edges) = request_snapshot(context, request, |event, payload| {
        context.emit(event, payload)
    })?;
    Ok(json!(edges))
}

pub(super) fn create_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    match create_edge_result(context, request) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn create_edge_result(context: &Context, request: &ControlRequest) -> Result<Value, ControlError> {
    let params: CreateEdgeParams = serde_json::from_value(request.params.clone())
        .map_err(|error| super::invalid_input(error.to_string()))?;
    if params.source.trim().is_empty() || params.target.trim().is_empty() {
        return Err(super::invalid_input("source and target are required"));
    }

    let value = context.request_frontend(
        CREATE_EDGE_EVENT,
        json!({
            "workspaceId": request.workspace_id,
            "params": {
                "source": params.source,
                "target": params.target,
                "sourceHandle": params.source_handle,
                "targetHandle": params.target_handle,
            },
        }),
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
    )?;
    verify_workspace(&value, &request.workspace_id)?;
    let edge: GraphEdge = value
        .get("edge")
        .cloned()
        .ok_or_else(|| super::invalid_input("the canvas returned an invalid edge"))
        .and_then(|value| {
            serde_json::from_value(value).map_err(|_| super::invalid_input("invalid edge"))
        })?;

    let mut graphs = lock(&context.graphs, "the graph cache is unavailable")?;
    graph::insert(&mut graphs, &request.workspace_id, edge.clone())?;
    Ok(json!({ "edgeId": edge.id }))
}

pub(super) fn delete_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    match delete_edge_result(context, request) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn delete_edge_result(context: &Context, request: &ControlRequest) -> Result<Value, ControlError> {
    let params: DeleteEdgeParams = serde_json::from_value(request.params.clone())
        .map_err(|error| super::invalid_input(error.to_string()))?;
    if params.id.trim().is_empty() {
        return Err(super::invalid_input("edge id is required"));
    }

    let value = context.request_frontend(
        DELETE_EDGE_EVENT,
        json!({ "workspaceId": request.workspace_id, "edgeId": params.id }),
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
    )?;
    verify_workspace(&value, &request.workspace_id)?;
    let edge_id = value
        .get("edgeId")
        .and_then(Value::as_str)
        .ok_or_else(|| super::invalid_input("the canvas returned no edge id"))?;

    let mut graphs = lock(&context.graphs, "the graph cache is unavailable")?;
    graph::remove(&mut graphs, &request.workspace_id, edge_id);
    Ok(json!({ "edgeId": edge_id }))
}

pub(super) fn list_terminals(context: &Context, request: &ControlRequest) -> ControlResponse {
    let mut sessions = context.terminals.list();
    sessions.sort_by(|left, right| left.id.cmp(&right.id));
    ControlResponse::ok(request.id.clone(), json!(sessions))
}
