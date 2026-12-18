use std::time::Duration;

use piettro_control::ControlCommand;
use piettro_control::ControlError;
use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, MAX_NOTE_BYTES, MAX_NOTE_TITLE_CHARS,
    NoteCreateParams, NoteIdParams, NoteSetParams,
};
use serde_json::{Value, json};

use super::bridge::{Context, internal_error};
use super::invalid_input;
use super::validation::{validate_note_bytes, validate_note_text};
use super::{control_failure, workspace_mismatch};

const NOTE_EVENT: &str = "control:note";

pub(super) fn notes(context: &Context, request: &ControlRequest) -> ControlResponse {
    notes_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

pub(super) fn notes_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let (operation, params) = match note_payload(request) {
        Ok(payload) => payload,
        Err(error) => return control_failure(request, error),
    };
    let payload = json!({
        "workspaceId": request.workspace_id,
        "op": operation,
        "params": params,
    });
    let value = match context.request_frontend_with(
        NOTE_EVENT,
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

    let result = if request.command == ControlCommand::NoteList {
        match value.get("notes").and_then(Value::as_array) {
            Some(notes) => json!(notes),
            None => {
                return control_failure(
                    request,
                    invalid_input("the canvas returned invalid notes"),
                );
            }
        }
    } else {
        match value.get("note").cloned() {
            Some(note) => note,
            None => {
                return control_failure(request, invalid_input("the canvas returned no note"));
            }
        }
    };

    ControlResponse::ok(request.id.clone(), result)
}

fn note_payload(request: &ControlRequest) -> Result<(&'static str, Value), ControlError> {
    match request.command {
        ControlCommand::NoteList => Ok(("list", json!({}))),
        ControlCommand::NoteGet => {
            let params: NoteIdParams = serde_json::from_value(request.params.clone())
                .map_err(|error| invalid_input(error.to_string()))?;
            let id = params.id.trim();
            if id.is_empty() {
                return Err(invalid_input("note id is required"));
            }
            Ok(("get", json!({ "id": id })))
        }
        ControlCommand::NoteSet => {
            let params: NoteSetParams = serde_json::from_value(request.params.clone())
                .map_err(|error| invalid_input(error.to_string()))?;
            let id = params.id.trim();
            if id.is_empty() {
                return Err(invalid_input("note id is required"));
            }
            validate_note_bytes("content", &params.content, MAX_NOTE_BYTES)?;
            Ok(("set", json!({ "id": id, "content": params.content })))
        }
        ControlCommand::NoteCreate => {
            let params: NoteCreateParams = serde_json::from_value(request.params.clone())
                .map_err(|error| invalid_input(error.to_string()))?;
            let title = validate_note_text("title", params.title.as_deref(), MAX_NOTE_TITLE_CHARS)?;
            let color = validate_note_text("color", params.color.as_deref(), 64)?;
            if let Some(content) = params.content.as_deref() {
                validate_note_bytes("content", content, MAX_NOTE_BYTES)?;
            }
            Ok((
                "create",
                json!({ "title": title, "color": color, "content": params.content }),
            ))
        }
        _ => Err(internal_error("unsupported note operation")),
    }
}
