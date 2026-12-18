use piettro_control::ControlCommand;
use piettro_control::protocol::{ControlRequest, ControlResponse};
use serde_json::json;

use super::bridge::Context;
use super::canvas::{
    create_edge, create_terminal, delete_edge, list_edges, list_nodes, list_terminals,
};
use super::messaging::{inbox, reply, tell_with};
use super::notes::notes;
use super::validation::constant_time_eq;

pub(super) fn dispatch(
    request: &ControlRequest,
    token: &str,
    context: &Context,
) -> ControlResponse {
    if !constant_time_eq(request.token.as_bytes(), token.as_bytes()) {
        return ControlResponse::error(request.id.clone(), "unauthorized", "invalid control token");
    }
    if request.workspace_id.trim().is_empty() {
        return ControlResponse::error(
            request.id.clone(),
            "invalid_input",
            "workspace id is required",
        );
    }

    match request.command {
        ControlCommand::Ping => ControlResponse::ok(
            request.id.clone(),
            json!({ "app": "piettro", "version": env!("CARGO_PKG_VERSION") }),
        ),
        ControlCommand::ListNodes => list_nodes(context, request),
        ControlCommand::CreateTerminal => create_terminal(context, request),
        ControlCommand::ListEdges => list_edges(context, request),
        ControlCommand::CreateEdge => create_edge(context, request),
        ControlCommand::DeleteEdge => delete_edge(context, request),
        ControlCommand::ListTerminals => list_terminals(context, request),
        ControlCommand::NoteList
        | ControlCommand::NoteGet
        | ControlCommand::NoteSet
        | ControlCommand::NoteCreate => notes(context, request),
        ControlCommand::Tell => tell_with(context, request, |event, payload| {
            context.emit(event, payload)
        }),
        ControlCommand::Inbox => inbox(context, request),
        ControlCommand::Reply => reply(context, request),
    }
}
