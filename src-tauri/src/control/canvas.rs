use std::time::Duration;

use piettro_control::ControlError;
use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, CreateEdgeParams, DeleteEdgeParams,
    MAX_SESSIONS,
};
use serde_json::{Value, json};

use super::bridge::{Context, internal_error, lock};
use super::graph::{self, GraphEdge};
use super::invalid_input;
use super::validation::validated_create_params;
use super::{
    control_error_response, control_failure, workspace_mismatch, workspace_mismatch_error,
};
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
    let (nodes, _) = match request_snapshot(context, request, emit) {
        Ok(snapshot) => snapshot,
        Err(error) => return control_failure(request, error),
    };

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

    ControlResponse::ok(request.id.clone(), json!(result))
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
    let params = match validated_create_params(&request.params) {
        Ok(params) => params,
        Err(error) => return control_error_response(request, error),
    };

    if context.terminals.list().len() >= MAX_SESSIONS {
        return ControlResponse::error(
            request.id.clone(),
            "limit_exceeded",
            format!("at most {MAX_SESSIONS} sessions can run at once"),
        );
    }

    let provider = params.provider.clone();
    let payload = json!({
        "params": {
            "provider": provider,
            "name": params.name,
        },
        "workspaceId": request.workspace_id,
    });
    let value = match context.request_frontend_with(
        CREATE_TERMINAL_EVENT,
        payload,
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
        emit,
    ) {
        Ok(value) => value,
        Err(error) => return control_failure(request, error),
    };

    let workspace_id = value.get("workspaceId").and_then(Value::as_str);
    if workspace_id != Some(request.workspace_id.as_str()) {
        return workspace_mismatch(request);
    }

    let Some(node_id) = value.get("nodeId").and_then(Value::as_str) else {
        return ControlResponse::error(
            request.id.clone(),
            "internal",
            "the canvas returned an invalid node id",
        );
    };

    let cwd = match context.workspaces.path_for(&request.workspace_id) {
        Ok(cwd) => cwd,
        Err(error) => return control_error_response(request, error),
    };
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
    let session = match context.terminals.start(&spec, std::sync::Arc::new(())) {
        Ok(session) => session,
        Err(error) => return control_error_response(request, error),
    };
    if session.kind == SessionKind::Agent.as_str() {
        context.emit_analytics(
            "agent_session_created",
            json!({
                "provider": provider.unwrap_or_else(|| "unknown".into()),
                "source": "control",
            }),
        );
    }

    ControlResponse::ok(
        request.id.clone(),
        json!({ "nodeId": node_id, "sessionId": session.id }),
    )
}

pub(super) fn list_edges(context: &Context, request: &ControlRequest) -> ControlResponse {
    let (_, edges) = match request_snapshot(context, request, |event, payload| {
        context.emit(event, payload)
    }) {
        Ok(snapshot) => snapshot,
        Err(error) => return control_failure(request, error),
    };
    ControlResponse::ok(request.id.clone(), json!(edges))
}

pub(super) fn create_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    let params: CreateEdgeParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    if params.source.trim().is_empty() || params.target.trim().is_empty() {
        return control_failure(request, invalid_input("source and target are required"));
    }

    let value = match context.request_frontend_with(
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
        |event, payload| context.emit(event, payload),
    ) {
        Ok(value) => value,
        Err(error) => return control_failure(request, error),
    };

    let workspace_id = value.get("workspaceId").and_then(Value::as_str);
    if workspace_id != Some(request.workspace_id.as_str()) {
        return workspace_mismatch(request);
    }
    let edge: GraphEdge = match value
        .get("edge")
        .cloned()
        .ok_or_else(|| invalid_input("the canvas returned an invalid edge"))
        .and_then(|value| serde_json::from_value(value).map_err(|_| invalid_input("invalid edge")))
    {
        Ok(edge) => edge,
        Err(error) => return control_failure(request, error),
    };

    {
        let mut graphs = match lock(&context.graphs, "the graph cache is unavailable") {
            Ok(graphs) => graphs,
            Err(error) => return control_failure(request, error),
        };
        if let Err(error) = graph::insert(&mut graphs, &request.workspace_id, edge.clone()) {
            return control_failure(request, error);
        }
    }

    ControlResponse::ok(request.id.clone(), json!({ "edgeId": edge.id }))
}

pub(super) fn delete_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    let params: DeleteEdgeParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    if params.id.trim().is_empty() {
        return control_failure(request, invalid_input("edge id is required"));
    }

    let value = match context.request_frontend_with(
        DELETE_EDGE_EVENT,
        json!({ "workspaceId": request.workspace_id, "edgeId": params.id }),
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
        |event, payload| context.emit(event, payload),
    ) {
        Ok(value) => value,
        Err(error) => return control_failure(request, error),
    };

    let workspace_id = value.get("workspaceId").and_then(Value::as_str);
    if workspace_id != Some(request.workspace_id.as_str()) {
        return workspace_mismatch(request);
    }
    let edge_id = match value.get("edgeId").and_then(Value::as_str) {
        Some(edge_id) => edge_id.to_string(),
        None => return control_failure(request, invalid_input("the canvas returned no edge id")),
    };

    {
        let mut graphs = match lock(&context.graphs, "the graph cache is unavailable") {
            Ok(graphs) => graphs,
            Err(error) => return control_failure(request, error),
        };
        graph::remove(&mut graphs, &request.workspace_id, &edge_id);
    }

    ControlResponse::ok(request.id.clone(), json!({ "edgeId": edge_id }))
}

pub(super) fn list_terminals(context: &Context, request: &ControlRequest) -> ControlResponse {
    let mut sessions = context.terminals.list();
    sessions.sort_by(|left, right| left.id.cmp(&right.id));
    ControlResponse::ok(request.id.clone(), json!(sessions))
}
