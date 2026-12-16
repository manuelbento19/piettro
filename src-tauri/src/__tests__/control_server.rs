use std::fs;
use std::path::Path;

use piettro_control::Client;

use crate::persistence::Db;

use super::*;

fn request(command: ControlCommand, params: Value) -> ControlRequest {
    ControlRequest {
        token: "token".into(),
        id: "req-1".into(),
        workspace_id: "ws-1".into(),
        command,
        params,
    }
}

fn test_dir() -> std::path::PathBuf {
    #[cfg(unix)]
    let root = std::path::PathBuf::from("/tmp");
    #[cfg(not(unix))]
    let root = std::env::temp_dir();

    let path = root.join(format!("piettro-app-control-{}", Uuid::new_v4().simple()));
    fs::create_dir_all(&path).unwrap();
    path
}

fn test_context(root: &Path) -> (Context, String) {
    let workspaces = WorkspaceRepo::new(Db::open_in_memory().unwrap());
    let workspace = workspaces
        .create(
            "Test".into(),
            root.to_string_lossy().into_owned(),
            None,
            None,
        )
        .unwrap();
    let context = Context {
        emitter: None,
        terminals: TerminalManager::new(),
        workspaces,
        graphs: Mutex::new(GraphCache::new()),
        pending: Mutex::new(HashMap::new()),
        mailboxes: Mutex::new(HashMap::new()),
        waiters: Mutex::new(HashMap::new()),
        workflow_started: Mutex::new(HashSet::new()),
    };
    (context, workspace.id)
}

#[test]
fn ping_round_trips_over_the_control_channel() {
    let dir = test_dir();
    let workspaces = WorkspaceRepo::new(Db::open_in_memory().unwrap());
    let control = AppControl::start::<tauri::Wry>(&dir, None, TerminalManager::new(), workspaces);
    assert!(control.enabled());

    let endpoint = control.endpoint().unwrap().clone();
    let token = control.token().unwrap().to_string();
    let mut client = Client::connect(&endpoint, token, "ws-1").unwrap();
    let result = client.ping().unwrap();
    assert_eq!(result["app"], "piettro");
    assert!(
        result["version"]
            .as_str()
            .is_some_and(|value| !value.is_empty())
    );

    control.shutdown();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn dispatch_checks_the_token() {
    let dir = test_dir();
    let (context, _) = test_context(&dir);
    let request = request(ControlCommand::Ping, Value::Null);
    let response = dispatch(&request, "right", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "unauthorized");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn dispatch_requires_a_workspace_id() {
    let dir = test_dir();
    let (context, _) = test_context(&dir);
    let mut request = request(ControlCommand::Ping, Value::Null);
    request.workspace_id = " ".into();
    let response = dispatch(&request, "token", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "invalid_input");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn list_nodes_reports_a_missing_app_bridge() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(ControlCommand::ListNodes, Value::Null);
    request.workspace_id = workspace_id;
    let response = dispatch(&request, "token", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "transport_error");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn spawn_rejects_an_unknown_provider() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": "not-a-provider" }),
    );
    request.workspace_id = workspace_id;
    let response = dispatch(&request, "token", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "invalid_input");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn spawn_rejects_an_oversized_name() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": "opencode", "name": "x".repeat(MAX_NAME_LEN + 1) }),
    );
    request.workspace_id = workspace_id;
    let response = dispatch(&request, "token", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "invalid_input");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn spawn_starts_a_session_and_returns_its_id() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": null, "name": "smoke" }),
    );
    request.workspace_id = workspace_id;
    let context_ref = &context;
    let request_ref = &request;

    let response = create_terminal_with(context_ref, request_ref, |_, payload| {
        assert!(payload.get("provider").is_none());
        assert!(payload["params"]["provider"].is_null());
        assert_eq!(payload["params"]["name"].as_str(), Some("smoke"));
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({
                "workspaceId": request_ref.workspace_id,
                "nodeId": "node-1",
            })),
            None,
        );
        Ok(())
    });

    assert!(response.ok, "{:?}", response.error);
    let result = response.result.unwrap();
    assert_eq!(result["nodeId"], "node-1");
    let session_id = result["sessionId"].as_str().unwrap();
    let session = context.terminals.find_by_node("node-1").unwrap();
    assert_eq!(session.id, session_id);
    context.terminals.kill(session_id).unwrap();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn spawn_rejects_a_workspace_mismatch() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(ControlCommand::CreateTerminal, json!({}));
    request.workspace_id = workspace_id;
    let context_ref = &context;

    let response = create_terminal_with(context_ref, &request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": "other", "nodeId": "node-mismatch" })),
            None,
        );
        Ok(())
    });

    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "workspace_mismatch");
    assert!(context.terminals.list().is_empty());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn list_nodes_rejects_a_workspace_mismatch() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(ControlCommand::ListNodes, Value::Null);
    request.workspace_id = workspace_id;
    let context_ref = &context;

    let response = list_nodes_with(context_ref, &request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": "other", "snapshot": { "nodes": [], "edges": [] } })),
            None,
        );
        Ok(())
    });

    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "workspace_mismatch");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn request_frontend_times_out_when_no_one_answers() {
    let dir = test_dir();
    let (context, _) = test_context(&dir);

    let error = context
        .request_frontend_with(
            CREATE_TERMINAL_EVENT,
            json!({}),
            Duration::from_millis(20),
            |_, _| Ok(()),
        )
        .unwrap_err();

    assert_eq!(error.code, "timeout");
    assert!(context.pending.lock().unwrap().is_empty());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn note_commands_round_trip_through_the_bridge() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let note = json!({
        "id": "note-1",
        "title": "Title",
        "content": "Body",
    });
    let context_ref = &context;

    let mut list_request = request(ControlCommand::NoteList, Value::Null);
    list_request.workspace_id = workspace_id.clone();
    let listed = notes_with(context_ref, &list_request, |_, payload| {
        assert_eq!(payload["op"], "list");
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "notes": [note.clone()] })),
            None,
        );
        Ok(())
    });
    assert!(listed.ok, "{:?}", listed.error);
    assert_eq!(listed.result.unwrap()[0]["id"], "note-1");

    let mut set_request = request(
        ControlCommand::NoteSet,
        json!({ "id": "note-1", "content": "Updated" }),
    );
    set_request.workspace_id = workspace_id.clone();
    let updated_note = json!({
        "id": "note-1",
        "title": "Title",
        "content": "Updated",
    });
    let updated = notes_with(context_ref, &set_request, |_, payload| {
        assert_eq!(payload["op"], "set");
        assert_eq!(payload["params"]["content"], "Updated");
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "note": updated_note.clone() })),
            None,
        );
        Ok(())
    });
    assert!(updated.ok, "{:?}", updated.error);
    assert_eq!(updated.result.unwrap()["content"], "Updated");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn note_set_rejects_an_oversized_body() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let mut request = request(
        ControlCommand::NoteSet,
        json!({ "id": "note-1", "content": "x".repeat(MAX_NOTE_BYTES + 1) }),
    );
    request.workspace_id = workspace_id;
    let response = dispatch(&request, "token", &context);
    assert!(!response.ok);
    assert_eq!(response.error.unwrap().code, "invalid_input");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn tell_refuses_a_shell_target() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let context_ref = &context;
    let mut create_request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": null, "name": "Shell" }),
    );
    create_request.workspace_id = workspace_id.clone();
    let response = create_terminal_with(context_ref, &create_request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "nodeId": "node-1" })),
            None,
        );
        Ok(())
    });
    assert!(response.ok, "{:?}", response.error);
    let session_id = response.result.unwrap()["sessionId"]
        .as_str()
        .unwrap()
        .to_string();

    let mut tell_request = request(
        ControlCommand::Tell,
        json!({
            "target": session_id,
            "from": session_id,
            "message": "hello",
        }),
    );
    tell_request.workspace_id = workspace_id;
    let response = tell_with(context_ref, &tell_request, |_, _| Ok(()));
    assert!(!response.ok, "{:?}", response.result);
    assert_eq!(response.error.unwrap().code, "invalid_input");

    context.terminals.kill(&session_id).ok();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn messaging_delivers_then_inbox_drains_between_connected_sessions() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let context_ref = &context;
    let provider = crate::agents::provider("opencode").expect("a known provider");
    if provider.resolve_program().is_err() {
        let _ = fs::remove_dir_all(&dir);
        return;
    }

    let mut first_request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": "opencode", "name": "A" }),
    );
    first_request.workspace_id = workspace_id.clone();
    let first = create_terminal_with(context_ref, &first_request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "nodeId": "node-1" })),
            None,
        );
        Ok(())
    });
    assert!(first.ok, "{:?}", first.error);

    let mut second_request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": "opencode", "name": "B" }),
    );
    second_request.workspace_id = workspace_id.clone();
    let second = create_terminal_with(context_ref, &second_request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "nodeId": "node-2" })),
            None,
        );
        Ok(())
    });
    assert!(second.ok, "{:?}", second.error);

    let first_session = first.result.unwrap()["sessionId"]
        .as_str()
        .unwrap()
        .to_string();
    let second_session = second.result.unwrap()["sessionId"]
        .as_str()
        .unwrap()
        .to_string();
    let mut tell_request = request(
        ControlCommand::Tell,
        json!({
            "target": second_session,
            "from": first_session,
            "message": "hello",
        }),
    );
    tell_request.workspace_id = workspace_id.clone();
    let sent = tell_with(context_ref, &tell_request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({
                "workspaceId": workspace_id.clone(),
                "snapshot": {
                    "nodes": [
                        { "id": "node-1", "type": "terminal" },
                        { "id": "node-2", "type": "terminal" },
                    ],
                    "edges": [{ "id": "edge-1", "source": "node-1", "target": "node-2" }],
                },
            })),
            None,
        );
        Ok(())
    });
    assert!(sent.ok, "{:?}", sent.error);
    let message_id = sent.result.unwrap()["id"].as_str().unwrap().to_string();

    let mut inbox_request = request(
        ControlCommand::Inbox,
        json!({ "session": second_session.clone() }),
    );
    inbox_request.workspace_id = workspace_id.clone();
    let received = inbox(&context, &inbox_request);
    assert!(received.ok, "{:?}", received.error);
    let received = received.result.unwrap();
    assert_eq!(received["messages"][0]["text"], "hello");
    assert_eq!(received["messages"][0]["from"], first_session);

    let mut reply_request = request(
        ControlCommand::Reply,
        json!({ "id": message_id, "message": "hi back" }),
    );
    reply_request.workspace_id = workspace_id.clone();
    let replied = reply(&context, &reply_request);
    assert!(!replied.ok, "{:?}", replied.result);
    assert_eq!(replied.error.unwrap().code, "no_pending_request");

    let mut source_inbox_request = request(
        ControlCommand::Inbox,
        json!({ "session": first_session.clone() }),
    );
    source_inbox_request.workspace_id = workspace_id;
    let source_inbox = inbox(&context, &source_inbox_request);
    assert!(source_inbox.ok, "{:?}", source_inbox.error);
    assert!(
        source_inbox.result.unwrap()["messages"]
            .as_array()
            .unwrap()
            .is_empty()
    );

    context.terminals.kill(&first_session).ok();
    context.terminals.kill(&second_session).ok();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn waiters_only_receive_the_correlated_reply() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let context_ref = &context;
    let mut create_request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": null, "name": "Waiter" }),
    );
    create_request.workspace_id = workspace_id.clone();
    let response = create_terminal_with(context_ref, &create_request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "nodeId": "node-1" })),
            None,
        );
        Ok(())
    });
    assert!(response.ok, "{:?}", response.error);
    let session_id = response.result.unwrap()["sessionId"]
        .as_str()
        .unwrap()
        .to_string();

    let receiver = register_waiter(&context, "msg-1", &workspace_id, &session_id);

    let mut denied = request(
        ControlCommand::Reply,
        json!({ "id": "msg-1", "message": "no", "from": "other" }),
    );
    denied.workspace_id = workspace_id.clone();
    let denied = reply(&context, &denied);
    assert!(!denied.ok, "{:?}", denied.error);
    assert_eq!(denied.error.unwrap().code, "invalid_input");
    assert!(receiver.try_recv().is_err());

    let mut accepted = request(
        ControlCommand::Reply,
        json!({ "id": "msg-1", "message": "hi back", "from": session_id }),
    );
    accepted.workspace_id = workspace_id.clone();
    let accepted = reply(&context, &accepted);
    assert!(accepted.ok, "{:?}", accepted.error);
    assert_eq!(accepted.result.unwrap()["replied"], true);
    assert_eq!(receiver.try_recv().unwrap(), "hi back");

    unregister_waiter(&context, "msg-1");
    context.terminals.kill(&session_id).ok();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn resolve_session_rejects_another_workspace() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let context_ref = &context;
    let mut request = request(
        ControlCommand::CreateTerminal,
        json!({ "provider": null, "name": "Scoped" }),
    );
    request.workspace_id = workspace_id.clone();
    let response = create_terminal_with(context_ref, &request, |_, payload| {
        let request_id = payload["requestId"].as_str().unwrap().to_string();
        context_ref.respond(
            &request_id,
            Some(json!({ "workspaceId": workspace_id, "nodeId": "node-1" })),
            None,
        );
        Ok(())
    });
    assert!(response.ok, "{:?}", response.error);
    let session_id = response.result.unwrap()["sessionId"]
        .as_str()
        .unwrap()
        .to_string();

    let error = resolve_session(&context, &session_id, "other-workspace").unwrap_err();
    assert_eq!(error.code, "workspace_mismatch");

    context.terminals.kill(&session_id).ok();
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn messaging_requires_both_sessions_to_be_attached() {
    let dir = test_dir();
    let (context, workspace_id) = test_context(&dir);
    let session = crate::terminal::SessionInfo {
        id: "session-1".into(),
        kind: SessionKind::Agent.as_str().into(),
        program: "test".into(),
        cwd: dir.to_string_lossy().into_owned(),
        cols: 80,
        rows: 24,
        node_id: None,
        workspace_id: Some(workspace_id),
    };
    let request = request(ControlCommand::Tell, Value::Null);

    let error = ensure_connected(&context, &request, &session, &session).unwrap_err();
    assert_eq!(error.code, "not_connected");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn smoke_control_channel_with_two_sessions() {
    use std::sync::{Arc, Mutex};

    use piettro_control::ClientError;
    use rusqlite::params;
    use tauri::Listener;

    let dir = test_dir();
    let workspace_id = "13436201-63de-4216-a92e-c717c1c72799".to_string();
    let project_path = std::env::current_dir().unwrap();
    let db = Db::open_in_memory().unwrap();
    db.with_conn(|conn| {
        conn.execute(
            "INSERT INTO workspaces (id, name, project_path, viewport_x, viewport_y, viewport_zoom, created_at, updated_at, last_opened_at, icon, color) VALUES (?1, 'Smoke', ?2, 0, 0, 1, '2026-11-26T00:00:00Z', '2026-11-26T00:00:00Z', '2026-11-26T00:00:00Z', NULL, NULL)",
            params![workspace_id, project_path.to_string_lossy()],
        )
        .map_err(|error| AppError::Db(error.to_string()))?;
        Ok(())
    })
    .unwrap();
    let workspaces = WorkspaceRepo::new(db);
    let terminals = TerminalManager::new();

    let app = tauri::test::mock_app();
    let handle = app.handle().clone();
    let control_slot: Arc<Mutex<Option<AppControl>>> = Arc::new(Mutex::new(None));
    let nodes: Arc<Mutex<Vec<Value>>> = Arc::new(Mutex::new(Vec::new()));
    let edges: Arc<Mutex<Vec<Value>>> = Arc::new(Mutex::new(Vec::new()));

    let slot = control_slot.clone();
    let workspace = workspace_id.clone();
    let shared_nodes = nodes.clone();
    let shared_edges = edges.clone();
    let _snapshot_listener = handle.listen("control:snapshot", move |event| {
        let payload: Value = serde_json::from_str(event.payload()).unwrap();
        let request_id = payload["requestId"].as_str().unwrap();
        let snapshot_nodes = shared_nodes.lock().unwrap().clone();
        let snapshot_edges = shared_edges.lock().unwrap().clone();
        let guard = slot.lock().unwrap();
        if let Some(control) = guard.as_ref() {
            control.respond(
                request_id,
                Some(json!({
                    "workspaceId": workspace,
                    "snapshot": { "nodes": snapshot_nodes, "edges": snapshot_edges },
                })),
                None,
            );
        }
    });

    let slot = control_slot.clone();
    let workspace = workspace_id.clone();
    let shared_nodes = nodes.clone();
    let _create_listener = handle.listen("control:create-terminal", move |event| {
        let payload: Value = serde_json::from_str(event.payload()).unwrap();
        let request_id = payload["requestId"].as_str().unwrap();
        let node_id = format!("node-{}", shared_nodes.lock().unwrap().len() + 1);
        shared_nodes.lock().unwrap().push(json!({
            "id": node_id,
            "type": "terminal",
            "name": payload["params"]["name"].clone(),
        }));
        let guard = slot.lock().unwrap();
        if let Some(control) = guard.as_ref() {
            control.respond(
                request_id,
                Some(json!({ "workspaceId": workspace, "nodeId": node_id })),
                None,
            );
        }
    });

    let slot = control_slot.clone();
    let workspace = workspace_id.clone();
    let shared_edges = edges.clone();
    let _create_edge_listener = handle.listen("control:create-edge", move |event| {
        let payload: Value = serde_json::from_str(event.payload()).unwrap();
        let request_id = payload["requestId"].as_str().unwrap();
        let edge = json!({
            "id": "edge-1",
            "source": payload["params"]["source"].clone(),
            "target": payload["params"]["target"].clone(),
        });
        shared_edges.lock().unwrap().push(edge.clone());
        let guard = slot.lock().unwrap();
        if let Some(control) = guard.as_ref() {
            control.respond(
                request_id,
                Some(json!({ "workspaceId": workspace, "edge": edge })),
                None,
            );
        }
    });

    let slot = control_slot.clone();
    let workspace = workspace_id.clone();
    let shared_edges = edges.clone();
    let _delete_edge_listener = handle.listen("control:delete-edge", move |event| {
        let payload: Value = serde_json::from_str(event.payload()).unwrap();
        let request_id = payload["requestId"].as_str().unwrap();
        let edge_id = payload["edgeId"].as_str().unwrap();
        shared_edges
            .lock()
            .unwrap()
            .retain(|edge| edge["id"].as_str() != Some(edge_id));
        let guard = slot.lock().unwrap();
        if let Some(control) = guard.as_ref() {
            control.respond(
                request_id,
                Some(json!({ "workspaceId": workspace, "edgeId": edge_id })),
                None,
            );
        }
    });

    let control = AppControl::start(&dir, Some(handle.clone()), terminals.clone(), workspaces);
    *control_slot.lock().unwrap() = Some(control);
    let endpoint = control_slot
        .lock()
        .unwrap()
        .as_ref()
        .unwrap()
        .endpoint()
        .unwrap()
        .clone();
    let token = control_slot
        .lock()
        .unwrap()
        .as_ref()
        .unwrap()
        .token()
        .unwrap()
        .to_string();

    let mut client = Client::connect(&endpoint, token.clone(), &workspace_id).unwrap();
    let ping = client.ping().unwrap();
    assert_eq!(ping["app"], "piettro");

    let initial_nodes = client
        .request_ok(ControlCommand::ListNodes, Value::Null)
        .unwrap();
    assert!(initial_nodes.as_array().unwrap().is_empty());

    let first = client
        .request_ok(
            ControlCommand::CreateTerminal,
            json!({ "provider": Value::Null, "name": "Agente A" }),
        )
        .unwrap();
    let second = client
        .request_ok(
            ControlCommand::CreateTerminal,
            json!({ "provider": Value::Null, "name": "Agente B" }),
        )
        .unwrap();
    let first_node_id = first["nodeId"].as_str().unwrap().to_string();
    let second_node_id = second["nodeId"].as_str().unwrap().to_string();
    let first_session_id = first["sessionId"].as_str().unwrap().to_string();
    let second_session_id = second["sessionId"].as_str().unwrap().to_string();
    assert_ne!(first_node_id, second_node_id);
    assert_ne!(first_session_id, second_session_id);

    let listed = client
        .request_ok(ControlCommand::ListNodes, Value::Null)
        .unwrap();
    let listed = listed.as_array().unwrap();
    assert_eq!(listed.len(), 2);
    let sessions: Vec<&str> = listed
        .iter()
        .filter_map(|node| node["sessionId"].as_str())
        .collect();
    assert!(sessions.contains(&first_session_id.as_str()));
    assert!(sessions.contains(&second_session_id.as_str()));

    let initial_edges = client
        .request_ok(ControlCommand::ListEdges, Value::Null)
        .unwrap();
    assert!(initial_edges.as_array().unwrap().is_empty());

    let created_edge = client
        .request_ok(
            ControlCommand::CreateEdge,
            json!({ "source": first_node_id, "target": second_node_id }),
        )
        .unwrap();
    assert_eq!(created_edge["edgeId"], "edge-1");

    let listed_edges = client
        .request_ok(ControlCommand::ListEdges, Value::Null)
        .unwrap();
    let listed_edges = listed_edges.as_array().unwrap();
    assert_eq!(listed_edges.len(), 1);
    assert_eq!(listed_edges[0]["id"], "edge-1");
    assert_eq!(listed_edges[0]["source"], first_node_id);
    assert_eq!(listed_edges[0]["target"], second_node_id);

    let deleted_edge = client
        .request_ok(ControlCommand::DeleteEdge, json!({ "id": "edge-1" }))
        .unwrap();
    assert_eq!(deleted_edge["edgeId"], "edge-1");
    let remaining_edges = client
        .request_ok(ControlCommand::ListEdges, Value::Null)
        .unwrap();
    assert!(remaining_edges.as_array().unwrap().is_empty());

    let mut mismatch =
        Client::connect(&endpoint, token, "00000000-0000-0000-0000-000000000000").unwrap();
    let error = mismatch
        .request_ok(ControlCommand::ListNodes, Value::Null)
        .unwrap_err();
    assert!(matches!(error, ClientError::Remote { ref code, .. } if code == "workspace_mismatch"));

    terminals.shutdown_all();
    control_slot.lock().unwrap().take().unwrap().shutdown();
    let _ = fs::remove_dir_all(&dir);
}
