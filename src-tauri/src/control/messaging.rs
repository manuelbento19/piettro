use std::sync::mpsc;
use std::time::Duration;

use piettro_control::ControlError;
use piettro_control::protocol::{
    ControlRequest, ControlResponse, InboxParams, MAX_INBOX, REPLY_TIMEOUT_SECS, ReplyParams,
    TellParams,
};
use serde_json::{Value, json};
use uuid::Uuid;

use super::bridge::{Context, StoredMessage, Waiter, internal_error, lock};
use super::canvas::request_snapshot;
use super::graph;
use super::validation::{required_session_id, validated_message};
use super::{control_failure, invalid_input, workspace_mismatch_error};
use crate::terminal::{SessionInfo, SessionKind};

pub(super) fn tell_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    match tell_result(context, request, emit) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn tell_result<F>(
    context: &Context,
    request: &ControlRequest,
    emit: F,
) -> Result<Value, ControlError>
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let params: TellParams = serde_json::from_value(request.params.clone())
        .map_err(|error| invalid_input(error.to_string()))?;
    let body = validated_message(&params.message)?;
    let from_id = required_session_id(params.from.as_deref(), "the sender session id is missing")?;
    let from = resolve_session(context, &from_id, &request.workspace_id)?;
    let to = resolve_session(context, &params.target, &request.workspace_id)?;
    ensure_messagable(&to)?;
    if from.id == to.id {
        return Err(invalid_input("a session cannot message itself"));
    }
    request_snapshot(context, request, emit)?;
    ensure_connected(context, request, &from, &to)?;

    let message_id = Uuid::new_v4().to_string();
    let message = StoredMessage {
        id: message_id.clone(),
        from: from.id.clone(),
        text: body,
    };
    let receiver = if params.wait {
        Some(register_waiter(
            context,
            &message_id,
            &request.workspace_id,
            &to.id,
        ))
    } else {
        None
    };
    if let Err(error) = deliver_message(context, &to.id, message) {
        if receiver.is_some() {
            unregister_waiter(context, &message_id);
        }
        return Err(error);
    }

    let reply = if let Some(receiver) = receiver {
        let result = receiver_recv(receiver);
        unregister_waiter(context, &message_id);
        result?
    } else {
        None
    };
    context.emit_analytics(
        "agent_message_sent",
        json!({
            "from_kind": from.kind,
            "to_kind": to.kind,
            "wait": params.wait,
        }),
    );
    if from.kind == SessionKind::Agent.as_str() && to.kind == SessionKind::Agent.as_str() {
        context.emit_workflow_started_once(&request.workspace_id);
    }
    Ok(json!({
        "id": message_id,
        "target": params.target,
        "delivered": true,
        "reply": reply,
    }))
}

pub(super) fn inbox(context: &Context, request: &ControlRequest) -> ControlResponse {
    match inbox_result(context, request) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn inbox_result(context: &Context, request: &ControlRequest) -> Result<Value, ControlError> {
    let params: InboxParams = serde_json::from_value(request.params.clone())
        .map_err(|error| invalid_input(error.to_string()))?;
    let session_id = required_session_id(params.session.as_deref(), "the session id is missing")?;
    let session = resolve_session(context, &session_id, &request.workspace_id)?;
    let mut mailboxes = lock(&context.mailboxes, "the inbox is unavailable")?;
    let messages = mailboxes.remove(&session.id).unwrap_or_default();
    let messages: Vec<Value> = messages
        .into_iter()
        .map(|message| {
            json!({
                "id": message.id,
                "from": message.from,
                "text": message.text,
            })
        })
        .collect();
    Ok(json!({ "messages": messages }))
}

pub(super) fn reply(context: &Context, request: &ControlRequest) -> ControlResponse {
    match reply_result(context, request) {
        Ok(result) => ControlResponse::ok(request.id.clone(), result),
        Err(error) => control_failure(request, error),
    }
}

fn reply_result(context: &Context, request: &ControlRequest) -> Result<Value, ControlError> {
    let params: ReplyParams = serde_json::from_value(request.params.clone())
        .map_err(|error| invalid_input(error.to_string()))?;
    let id = params.id.trim();
    if id.is_empty() {
        return Err(invalid_input("the message id is missing"));
    }
    let body = validated_message(&params.message)?;
    let from = params
        .from
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let mut waiters = lock(&context.waiters, "the waiters are unavailable")?;
    let Some(waiter) = waiters.get(id) else {
        return Err(ControlError {
            code: "no_pending_request".into(),
            message: format!("no `tell --wait` is waiting for message {id}"),
        });
    };
    if waiter.workspace_id != request.workspace_id {
        return Err(workspace_mismatch_error());
    }
    if from.is_some_and(|from| from != waiter.recipient) {
        return Err(invalid_input("only the original recipient can reply"));
    }
    let waiter = waiters.remove(id).expect("the waiter was just checked");
    let _ = waiter.sender.send(body);
    Ok(json!({ "id": id, "replied": true }))
}

pub(super) fn resolve_session(
    context: &Context,
    id: &str,
    workspace_id: &str,
) -> Result<SessionInfo, ControlError> {
    let id = id.trim();
    if id.is_empty() {
        return Err(invalid_input("a session id is required"));
    }
    let session = context
        .terminals
        .info(id)
        .ok()
        .or_else(|| context.terminals.find_by_node(id))
        .ok_or_else(|| ControlError {
            code: "session_not_found".into(),
            message: format!("no live session matches {id}"),
        })?;
    if session
        .workspace_id
        .as_deref()
        .is_some_and(|session_workspace| session_workspace != workspace_id)
    {
        return Err(ControlError {
            code: "workspace_mismatch".into(),
            message: "the session belongs to another workspace".into(),
        });
    }
    Ok(session)
}

fn ensure_messagable(session: &SessionInfo) -> Result<(), ControlError> {
    if session.kind != SessionKind::Agent.as_str() {
        return Err(invalid_input("only agent sessions can be messaged"));
    }
    Ok(())
}

pub(super) fn ensure_connected(
    context: &Context,
    request: &ControlRequest,
    from: &SessionInfo,
    to: &SessionInfo,
) -> Result<(), ControlError> {
    let (Some(from_node), Some(to_node)) = (from.node_id.as_deref(), to.node_id.as_deref()) else {
        return Err(ControlError {
            code: "not_connected".into(),
            message: "both sessions must be attached to canvas nodes before messaging".into(),
        });
    };
    let graphs = lock(&context.graphs, "the graph cache is unavailable")?;
    if !graph::is_connected(&graphs, &request.workspace_id, from_node, to_node) {
        return Err(ControlError {
            code: "not_connected".into(),
            message: "the nodes must be connected by an edge before messaging".into(),
        });
    }
    Ok(())
}

pub(super) fn register_waiter(
    context: &Context,
    message_id: &str,
    workspace_id: &str,
    recipient: &str,
) -> mpsc::Receiver<String> {
    let (sender, receiver) = mpsc::channel();
    if let Ok(mut waiters) = lock(&context.waiters, "the waiters are unavailable") {
        waiters.insert(
            message_id.to_string(),
            Waiter {
                workspace_id: workspace_id.to_string(),
                recipient: recipient.to_string(),
                sender,
            },
        );
    }
    receiver
}

pub(super) fn unregister_waiter(context: &Context, message_id: &str) {
    if let Ok(mut waiters) = lock(&context.waiters, "the waiters are unavailable") {
        waiters.remove(message_id);
    }
}

fn receiver_recv(receiver: mpsc::Receiver<String>) -> Result<Option<String>, ControlError> {
    match receiver.recv_timeout(Duration::from_secs(REPLY_TIMEOUT_SECS)) {
        Ok(reply) => Ok(Some(reply)),
        Err(mpsc::RecvTimeoutError::Timeout) => Ok(None),
        Err(mpsc::RecvTimeoutError::Disconnected) => {
            Err(internal_error("the reply channel disconnected"))
        }
    }
}

fn message_line(message: &str) -> Vec<u8> {
    let mut bytes = message.as_bytes().to_vec();
    bytes.push(b'\r');
    bytes
}

fn deliver_message(
    context: &Context,
    target: &str,
    message: StoredMessage,
) -> Result<(), ControlError> {
    context
        .terminals
        .write(target, &message_line(&message.text))
        .map_err(|error| internal_error(format!("could not deliver the message: {error}")))?;

    if let Ok(mut mailboxes) = lock(&context.mailboxes, "the inbox is unavailable") {
        let inbox = mailboxes.entry(target.to_string()).or_default();
        inbox.push(message);
        if inbox.len() > MAX_INBOX {
            inbox.remove(0);
        }
    }

    Ok(())
}
