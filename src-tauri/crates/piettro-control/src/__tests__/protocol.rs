use super::*;

#[test]
fn ping_deserializes_from_the_wire_format() {
    let request: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "ping",
    }))
    .expect("valid request");

    assert_eq!(request.workspace_id, "ws-1");
    assert_eq!(request.command, ControlCommand::Ping);
    assert_eq!(request.params, serde_json::Value::Null);
}

#[test]
fn commands_deserialize_from_snake_case_wire_format() {
    let list: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "list_nodes",
    }))
    .expect("valid request");
    let spawn: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "create_terminal",
    }))
    .expect("valid request");
    let edges: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "list_edges",
    }))
    .expect("valid request");
    let connect: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "create_edge",
    }))
    .expect("valid request");
    let disconnect: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "delete_edge",
    }))
    .expect("valid request");

    assert_eq!(list.command, ControlCommand::ListNodes);
    assert_eq!(spawn.command, ControlCommand::CreateTerminal);
    assert_eq!(edges.command, ControlCommand::ListEdges);
    assert_eq!(connect.command, ControlCommand::CreateEdge);
    assert_eq!(disconnect.command, ControlCommand::DeleteEdge);
}

#[test]
fn notes_and_messaging_deserialize_from_the_wire_format() {
    let note: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "note_set",
        "params": { "id": "note-1", "content": "Body" },
    }))
    .expect("valid request");
    let tell: ControlRequest = serde_json::from_value(serde_json::json!({
        "token": "t",
        "id": "req-2",
        "workspaceId": "ws-1",
        "command": "tell",
        "params": { "target": "s-2", "message": "hello", "from": "s-1", "wait": true },
    }))
    .expect("valid request");

    assert_eq!(note.command, ControlCommand::NoteSet);
    assert_eq!(note.params["content"], "Body");
    assert_eq!(tell.command, ControlCommand::Tell);
    assert_eq!(tell.params["wait"], true);
}

#[test]
fn params_default_to_empty_values() {
    let params: CreateTerminalParams =
        serde_json::from_value(serde_json::json!({})).expect("missing params should default");
    assert_eq!(params.provider, None);
    assert_eq!(params.name, None);
}

#[test]
fn unknown_command_is_rejected() {
    let result = serde_json::from_value::<ControlRequest>(serde_json::json!({
        "token": "t",
        "id": "req-1",
        "workspaceId": "ws-1",
        "command": "unknown",
    }));
    assert!(result.is_err());
}

#[test]
fn capability_brief_lists_every_command() {
    let text = capability_brief();
    for command in COMMANDS {
        let usage = command.usage.replacen("piettro", "\"$PIETTRO_CLI\"", 1);
        assert!(text.contains(&usage));
    }
}
