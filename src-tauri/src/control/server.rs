use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, CreateEdgeParams, CreateTerminalParams,
    DeleteEdgeParams, InboxParams, MAX_INBOX, MAX_MESSAGE_BYTES, MAX_NOTE_BYTES,
    MAX_NOTE_TITLE_CHARS, MAX_REQUEST_BYTES, MAX_SESSIONS, NoteCreateParams, NoteIdParams,
    NoteSetParams, REPLY_TIMEOUT_SECS, ReplyParams, TellParams,
};
use piettro_control::transport::{
    Listener, ListenerNonblockingMode, LocalSocketListener, LocalSocketStream,
};
use piettro_control::{ControlCommand, ControlError, Endpoint, transport};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Runtime};
use uuid::Uuid;

use super::graph::{self, GraphCache, GraphEdge};
use super::invalid_input;
use crate::domain::agent_preset::validate_provider;
use crate::errors::AppError;
use crate::repositories::workspace::WorkspaceRepo;
use crate::terminal::{SessionKind, TerminalManager, TerminalSpec};

const ACCEPT_POLL_INTERVAL: Duration = Duration::from_millis(20);
const SNAPSHOT_EVENT: &str = "control:snapshot";
const CREATE_TERMINAL_EVENT: &str = "control:create-terminal";
const CREATE_EDGE_EVENT: &str = "control:create-edge";
const DELETE_EDGE_EVENT: &str = "control:delete-edge";
const NOTE_EVENT: &str = "control:note";
const ANALYTICS_EVENT: &str = "control:analytics";
const MAX_NAME_LEN: usize = 80;

type EmitterFn = Box<dyn Fn(&str, Value) -> Result<(), String> + Send + Sync>;

pub struct AppControl {
    inner: Option<Inner>,
}

struct Inner {
    endpoint: Endpoint,
    #[cfg(test)]
    token: String,
    stop: Arc<AtomicBool>,
    thread: Mutex<Option<JoinHandle<()>>>,
    context: Arc<Context>,
}

struct Context {
    emitter: Option<EmitterFn>,
    terminals: TerminalManager,
    workspaces: WorkspaceRepo,
    graphs: Mutex<GraphCache>,
    pending: Mutex<HashMap<String, Pending>>,
    mailboxes: Mutex<HashMap<String, Vec<StoredMessage>>>,
    waiters: Mutex<HashMap<String, Waiter>>,
    workflow_started: Mutex<HashSet<String>>,
}

struct Waiter {
    workspace_id: String,
    recipient: String,
    sender: mpsc::Sender<String>,
}

#[derive(Debug, Clone)]
struct StoredMessage {
    id: String,
    from: String,
    text: String,
}

struct Pending {
    sender: mpsc::Sender<FrontendResponse>,
}

struct FrontendResponse {
    result: Option<Value>,
    error: Option<ControlError>,
}

impl AppControl {
    pub fn start<R: Runtime>(
        data_dir: &Path,
        app: Option<AppHandle<R>>,
        terminals: TerminalManager,
        workspaces: WorkspaceRepo,
    ) -> Self {
        let endpoint = endpoint_for(data_dir);
        let token = new_token();
        terminals.set_control_env(&endpoint.to_string(), &token, &cli_path());
        let emitter = app.map(|app| {
            Box::new(move |event: &str, payload: Value| {
                app.emit(event, payload).map_err(|error| error.to_string())
            }) as EmitterFn
        });

        let listener = match transport::bind(&endpoint) {
            Ok(listener) => listener,
            Err(error) => {
                log::warn!("control channel disabled (endpoint {endpoint}): {error}");
                return Self { inner: None };
            }
        };

        if let Err(error) = listener.set_nonblocking(ListenerNonblockingMode::Accept) {
            log::warn!("control channel disabled (nonblocking listener): {error}");
            transport::remove_endpoint(&endpoint);
            return Self { inner: None };
        }

        let context = Arc::new(Context {
            emitter,
            terminals,
            workspaces,
            graphs: Mutex::new(GraphCache::new()),
            pending: Mutex::new(HashMap::new()),
            mailboxes: Mutex::new(HashMap::new()),
            waiters: Mutex::new(HashMap::new()),
            workflow_started: Mutex::new(HashSet::new()),
        });
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = stop.clone();
        let thread_context = context.clone();
        let thread_token = token.clone();
        let thread = thread::Builder::new()
            .name("piettro-control".into())
            .spawn(move || serve(listener, thread_token, thread_context, thread_stop));

        let thread = match thread {
            Ok(thread) => thread,
            Err(error) => {
                log::warn!("control channel disabled (worker thread): {error}");
                transport::remove_endpoint(&endpoint);
                return Self { inner: None };
            }
        };

        log::info!("control channel listening on {endpoint}");
        Self {
            inner: Some(Inner {
                endpoint,
                #[cfg(test)]
                token,
                stop,
                thread: Mutex::new(Some(thread)),
                context,
            }),
        }
    }

    #[cfg(test)]
    fn enabled(&self) -> bool {
        self.inner.is_some()
    }

    #[cfg(test)]
    fn endpoint(&self) -> Option<&Endpoint> {
        self.inner.as_ref().map(|inner| &inner.endpoint)
    }

    #[cfg(test)]
    fn token(&self) -> Option<&str> {
        self.inner.as_ref().map(|inner| inner.token.as_str())
    }

    pub fn respond(
        &self,
        request_id: &str,
        result: Option<Value>,
        error: Option<ControlError>,
    ) -> bool {
        self.inner
            .as_ref()
            .is_some_and(|inner| inner.context.respond(request_id, result, error))
    }

    pub fn shutdown(&self) {
        let Some(inner) = self.inner.as_ref() else {
            return;
        };

        inner.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = inner.thread.lock().expect("control thread lock").take() {
            let _ = thread.join();
        }
        transport::remove_endpoint(&inner.endpoint);
    }
}

impl Drop for AppControl {
    fn drop(&mut self) {
        self.shutdown();
    }
}

impl Context {
    fn respond(
        &self,
        request_id: &str,
        result: Option<Value>,
        error: Option<ControlError>,
    ) -> bool {
        let Ok(mut pending) = lock(&self.pending, "the control bridge is unavailable") else {
            return false;
        };
        let Some(pending) = pending.remove(request_id) else {
            return false;
        };
        pending
            .sender
            .send(FrontendResponse { result, error })
            .is_ok()
    }

    fn emit_analytics(&self, name: &str, props: Value) {
        if let Err(error) = self.emit(ANALYTICS_EVENT, json!({ "name": name, "props": props })) {
            log::debug!("analytics emit skipped ({name}): {error}");
        }
    }

    fn emit_workflow_started_once(&self, workspace_id: &str) {
        let Ok(mut started) = lock(
            &self.workflow_started,
            "the control analytics state is unavailable",
        ) else {
            return;
        };
        if !started.insert(workspace_id.to_string()) {
            return;
        }
        drop(started);
        self.emit_analytics(
            "multi_agent_workflow_started",
            json!({ "workspace_id": workspace_id }),
        );
    }

    fn emit(&self, event: &str, payload: Value) -> Result<(), String> {
        let emitter = self
            .emitter
            .as_ref()
            .ok_or_else(|| "control bridge unavailable".to_string())?;
        emitter(event, payload)
    }

    fn request_frontend_with<F>(
        &self,
        event: &str,
        mut payload: Value,
        timeout: Duration,
        emit: F,
    ) -> Result<Value, ControlError>
    where
        F: FnOnce(&str, Value) -> Result<(), String>,
    {
        let request_id = Uuid::new_v4().to_string();
        let (sender, receiver) = mpsc::channel();

        {
            let mut pending = lock(&self.pending, "the control bridge is unavailable")?;
            pending.insert(request_id.clone(), Pending { sender });
        }

        if let Some(object) = payload.as_object_mut() {
            object.insert("requestId".into(), json!(request_id));
        } else {
            payload = json!({ "requestId": request_id });
        }

        if let Err(error) = emit(event, payload) {
            if let Ok(mut pending) = lock(&self.pending, "the control bridge is unavailable") {
                pending.remove(&request_id);
            }
            return Err(ControlError {
                code: "transport_error".into(),
                message: error,
            });
        }

        let response = receiver.recv_timeout(timeout);
        if let Ok(mut pending) = lock(&self.pending, "the control bridge is unavailable") {
            pending.remove(&request_id);
        }

        match response {
            Ok(response) => match (response.result, response.error) {
                (_, Some(error)) => Err(error),
                (Some(result), None) => Ok(result),
                (None, None) => Ok(Value::Null),
            },
            Err(RecvTimeoutError::Timeout) => Err(ControlError {
                code: "timeout".into(),
                message: "the canvas did not answer in time".into(),
            }),
            Err(RecvTimeoutError::Disconnected) => {
                Err(internal_error("control bridge disconnected"))
            }
        }
    }
}

fn internal_error(message: impl Into<String>) -> ControlError {
    ControlError {
        code: "internal".into(),
        message: message.into(),
    }
}

fn lock<'a, T>(mutex: &'a Mutex<T>, message: &str) -> Result<MutexGuard<'a, T>, ControlError> {
    mutex
        .lock()
        .map_err(|_| internal_error(format!("{message}: lock poisoned")))
}

fn endpoint_for(data_dir: &Path) -> Endpoint {
    #[cfg(unix)]
    {
        Endpoint::unix(data_dir.join("control.sock"))
    }

    #[cfg(not(unix))]
    {
        let _ = data_dir;
        Endpoint::pipe(format!(r"\\.\pipe\piettro-control-{}", std::process::id()))
    }
}

fn new_token() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn cli_path() -> PathBuf {
    std::env::current_exe().unwrap_or_else(|_| {
        PathBuf::from(if cfg!(windows) {
            "piettro.exe"
        } else {
            "piettro"
        })
    })
}

fn serve(
    listener: LocalSocketListener,
    token: String,
    context: Arc<Context>,
    stop: Arc<AtomicBool>,
) {
    while !stop.load(Ordering::Relaxed) {
        match listener.accept() {
            Ok(stream) => {
                let connection_token = token.clone();
                let connection_context = context.clone();
                if let Err(error) = thread::Builder::new()
                    .name("piettro-control-conn".into())
                    .spawn(move || handle_connection(stream, connection_token, connection_context))
                {
                    log::warn!("control connection rejected: {error}");
                }
            }
            Err(error) if error.kind() == ErrorKind::WouldBlock => {
                thread::sleep(ACCEPT_POLL_INTERVAL);
            }
            Err(error) => {
                log::warn!("control listener stopped: {error}");
                return;
            }
        }
    }
}

fn handle_connection(stream: LocalSocketStream, token: String, context: Arc<Context>) {
    let mut reader = BufReader::new(stream);

    loop {
        let mut line = String::new();
        let read = {
            let mut limited = (&mut reader).take((MAX_REQUEST_BYTES + 1) as u64);
            limited.read_line(&mut line)
        };
        match read {
            Ok(0) => return,
            Ok(_) if line.len() > MAX_REQUEST_BYTES => {
                let response = ControlResponse::error(
                    String::new(),
                    "payload_too_large",
                    format!("request exceeds {MAX_REQUEST_BYTES} bytes"),
                );
                let _ = write_response(&mut reader, &response);
                return;
            }
            Ok(_) => {}
            Err(error) if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => {
                thread::sleep(ACCEPT_POLL_INTERVAL);
                continue;
            }
            Err(error) => {
                log::debug!("control connection read failed: {error}");
                return;
            }
        }

        let response = match serde_json::from_str::<ControlRequest>(&line) {
            Ok(request) => dispatch(&request, &token, &context),
            Err(error) => ControlResponse::error(String::new(), "bad_request", error.to_string()),
        };

        if write_response(&mut reader, &response).is_err() {
            return;
        }
    }
}

fn write_response(
    reader: &mut BufReader<LocalSocketStream>,
    response: &ControlResponse,
) -> std::io::Result<()> {
    let mut payload = serde_json::to_string(response)
        .map_err(|error| std::io::Error::new(ErrorKind::InvalidData, error))?;
    payload.push('\n');
    reader.get_mut().write_all(payload.as_bytes())?;
    reader.get_mut().flush()
}

fn dispatch(request: &ControlRequest, token: &str, context: &Context) -> ControlResponse {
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

fn list_nodes(context: &Context, request: &ControlRequest) -> ControlResponse {
    list_nodes_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn list_nodes_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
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

fn request_snapshot<F>(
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

fn control_failure(request: &ControlRequest, error: ControlError) -> ControlResponse {
    ControlResponse::error(request.id.clone(), &error.code, error.message)
}

fn create_terminal(context: &Context, request: &ControlRequest) -> ControlResponse {
    create_terminal_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn create_terminal_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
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
    let session = match context.terminals.start(&spec, Arc::new(())) {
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

fn list_edges(context: &Context, request: &ControlRequest) -> ControlResponse {
    let (_, edges) = match request_snapshot(context, request, |event, payload| {
        context.emit(event, payload)
    }) {
        Ok(snapshot) => snapshot,
        Err(error) => return control_failure(request, error),
    };
    ControlResponse::ok(request.id.clone(), json!(edges))
}

fn create_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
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

fn delete_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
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

fn list_terminals(context: &Context, request: &ControlRequest) -> ControlResponse {
    let mut sessions = context.terminals.list();
    sessions.sort_by(|left, right| left.id.cmp(&right.id));
    ControlResponse::ok(request.id.clone(), json!(sessions))
}

fn notes(context: &Context, request: &ControlRequest) -> ControlResponse {
    notes_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn notes_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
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

fn validate_note_text(
    field: &str,
    value: Option<&str>,
    max_chars: usize,
) -> Result<Option<String>, ControlError> {
    normalized_text(field, value, max_chars, false).map_err(invalid_input)
}

fn validate_note_bytes(field: &str, value: &str, max: usize) -> Result<(), ControlError> {
    if value.len() > max {
        return Err(invalid_input(format!(
            "{field} must be at most {max} bytes"
        )));
    }
    if value
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(invalid_input(format!(
            "{field} must not contain control characters"
        )));
    }
    Ok(())
}

fn required_session_id(value: Option<&str>, missing: &str) -> Result<String, ControlError> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .ok_or_else(|| invalid_input(missing))
}

fn tell_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let params: TellParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    let body = match validated_message(&params.message) {
        Ok(body) => body,
        Err(error) => return control_failure(request, error),
    };
    let from_id =
        match required_session_id(params.from.as_deref(), "the sender session id is missing") {
            Ok(session_id) => session_id,
            Err(error) => return control_failure(request, error),
        };
    let from = match resolve_session(context, &from_id, &request.workspace_id) {
        Ok(session) => session,
        Err(error) => return control_failure(request, error),
    };
    let to = match resolve_session(context, &params.target, &request.workspace_id) {
        Ok(session) => session,
        Err(error) => return control_failure(request, error),
    };
    if let Err(error) = ensure_messagable(&to) {
        return control_failure(request, error);
    }
    if from.id == to.id {
        return control_failure(request, invalid_input("a session cannot message itself"));
    }
    if let Err(error) = request_snapshot(context, request, emit) {
        return control_failure(request, error);
    }
    if let Err(error) = ensure_connected(context, request, &from, &to) {
        return control_failure(request, error);
    }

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
        return control_failure(request, error);
    }

    let reply = if let Some(receiver) = receiver {
        let result = receiver_recv(receiver);
        unregister_waiter(context, &message_id);
        match result {
            Ok(reply) => reply,
            Err(error) => return control_failure(request, error),
        }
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
    ControlResponse::ok(
        request.id.clone(),
        json!({
            "id": message_id,
            "target": params.target,
            "delivered": true,
            "reply": reply,
        }),
    )
}

fn inbox(context: &Context, request: &ControlRequest) -> ControlResponse {
    let params: InboxParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    let session_id =
        match required_session_id(params.session.as_deref(), "the session id is missing") {
            Ok(session_id) => session_id,
            Err(error) => return control_failure(request, error),
        };
    let session = match resolve_session(context, &session_id, &request.workspace_id) {
        Ok(session) => session,
        Err(error) => return control_failure(request, error),
    };
    let messages = match lock(&context.mailboxes, "the inbox is unavailable") {
        Ok(mut mailboxes) => mailboxes.remove(&session.id).unwrap_or_default(),
        Err(error) => return control_failure(request, error),
    };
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
    ControlResponse::ok(request.id.clone(), json!({ "messages": messages }))
}

fn reply(context: &Context, request: &ControlRequest) -> ControlResponse {
    let params: ReplyParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    let id = params.id.trim();
    if id.is_empty() {
        return control_failure(request, invalid_input("the message id is missing"));
    }
    let body = match validated_message(&params.message) {
        Ok(body) => body,
        Err(error) => return control_failure(request, error),
    };
    let from = params
        .from
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let mut waiters = match lock(&context.waiters, "the waiters are unavailable") {
        Ok(waiters) => waiters,
        Err(error) => return control_failure(request, error),
    };
    let Some(waiter) = waiters.get(id) else {
        return control_failure(
            request,
            ControlError {
                code: "no_pending_request".into(),
                message: format!("no `tell --wait` is waiting for message {id}"),
            },
        );
    };
    if waiter.workspace_id != request.workspace_id {
        return workspace_mismatch(request);
    }
    if from.is_some_and(|from| from != waiter.recipient) {
        return control_failure(
            request,
            invalid_input("only the original recipient can reply"),
        );
    }
    let waiter = waiters.remove(id).expect("the waiter was just checked");
    let _ = waiter.sender.send(body);
    ControlResponse::ok(request.id.clone(), json!({ "id": id, "replied": true }))
}

fn validated_message(message: &str) -> Result<String, ControlError> {
    if message.trim().is_empty() {
        return Err(invalid_input("message must not be empty"));
    }
    if message.len() > MAX_MESSAGE_BYTES {
        return Err(invalid_input(format!(
            "message must be at most {MAX_MESSAGE_BYTES} bytes"
        )));
    }
    if message
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(invalid_input("message must not contain control characters"));
    }
    Ok(message.to_string())
}

fn resolve_session(
    context: &Context,
    id: &str,
    workspace_id: &str,
) -> Result<crate::terminal::SessionInfo, ControlError> {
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

fn ensure_messagable(session: &crate::terminal::SessionInfo) -> Result<(), ControlError> {
    if session.kind != SessionKind::Agent.as_str() {
        return Err(invalid_input("only agent sessions can be messaged"));
    }
    Ok(())
}

fn ensure_connected(
    context: &Context,
    request: &ControlRequest,
    from: &crate::terminal::SessionInfo,
    to: &crate::terminal::SessionInfo,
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

fn register_waiter(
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

fn unregister_waiter(context: &Context, message_id: &str) {
    if let Ok(mut waiters) = lock(&context.waiters, "the waiters are unavailable") {
        waiters.remove(message_id);
    }
}

fn receiver_recv(receiver: mpsc::Receiver<String>) -> Result<Option<String>, ControlError> {
    match receiver.recv_timeout(Duration::from_secs(REPLY_TIMEOUT_SECS)) {
        Ok(reply) => Ok(Some(reply)),
        Err(RecvTimeoutError::Timeout) => Ok(None),
        Err(RecvTimeoutError::Disconnected) => {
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

fn validated_create_params(params: &Value) -> Result<CreateTerminalParams, AppError> {
    let params: CreateTerminalParams = serde_json::from_value(params.clone())
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;

    let provider = params
        .provider
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(validate_provider)
        .transpose()?;
    let name = validate_text("name", params.name.as_deref(), MAX_NAME_LEN)?;

    Ok(CreateTerminalParams { provider, name })
}

fn validate_text(field: &str, value: Option<&str>, max: usize) -> Result<Option<String>, AppError> {
    normalized_text(field, value, max, true).map_err(AppError::InvalidInput)
}

fn normalized_text(
    field: &str,
    value: Option<&str>,
    max_chars: usize,
    allow_line_controls: bool,
) -> Result<Option<String>, String> {
    let Some(value) = value else {
        return Ok(None);
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > max_chars {
        return Err(format!("{field} must be at most {max_chars} characters"));
    }
    if trimmed.chars().any(|character| {
        character.is_control() && !(allow_line_controls && matches!(character, '\n' | '\r' | '\t'))
    }) {
        return Err(format!("{field} must not contain control characters"));
    }
    Ok(Some(trimmed.to_string()))
}

fn workspace_mismatch_error() -> ControlError {
    ControlError {
        code: "workspace_mismatch".into(),
        message: "the request workspace does not match the open workspace".into(),
    }
}

fn workspace_mismatch(request: &ControlRequest) -> ControlResponse {
    control_failure(request, workspace_mismatch_error())
}

fn control_error_response(request: &ControlRequest, error: AppError) -> ControlResponse {
    ControlResponse::error(request.id.clone(), error.code(), error.to_string())
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }

    let mut difference = 0u8;
    for (left, right) in left.iter().zip(right) {
        difference |= left ^ right;
    }
    difference == 0
}

#[cfg(test)]
#[path = "../__tests__/control_server.rs"]
mod tests;
