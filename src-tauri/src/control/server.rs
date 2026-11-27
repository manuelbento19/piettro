use std::collections::HashMap;
use std::env;
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, CreateEdgeParams, CreateTerminalParams,
    DeleteEdgeParams, ENV_CLI, ENV_SESSION, InboxParams, MAX_INBOX, MAX_MESSAGE_BYTES,
    MAX_NOTE_BYTES, MAX_NOTE_TITLE_CHARS, MAX_REQUEST_BYTES, MAX_SESSIONS, NoteCreateParams,
    NoteIdParams, NoteSetParams, REPLY_TIMEOUT_SECS, ReplyParams, TellParams,
};
use piettro_control::transport::{
    Listener, ListenerNonblockingMode, LocalSocketListener, LocalSocketStream,
};
use piettro_control::{ControlCommand, ControlError, Endpoint, transport};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Runtime};
use uuid::Uuid;

use super::graph::{self, GraphCache, GraphEdge};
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
        let pending = self
            .pending
            .lock()
            .ok()
            .and_then(|mut pending| pending.remove(request_id));

        match pending {
            Some(pending) => pending
                .sender
                .send(FrontendResponse { result, error })
                .is_ok(),
            None => false,
        }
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
            let mut pending = self
                .pending
                .lock()
                .map_err(|_| internal_error("control bridge lock poisoned"))?;
            pending.insert(request_id.clone(), Pending { sender });
        }

        if let Some(object) = payload.as_object_mut() {
            object.insert("requestId".into(), json!(request_id));
        } else {
            payload = json!({ "requestId": request_id });
        }

        if let Err(error) = emit(event, payload) {
            if let Ok(mut pending) = self.pending.lock() {
                pending.remove(&request_id);
            }
            return Err(ControlError {
                code: "transport_error".into(),
                message: error,
            });
        }

        let response = receiver.recv_timeout(timeout);
        if let Ok(mut pending) = self.pending.lock() {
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

fn invalid_input(message: impl Into<String>) -> ControlError {
    ControlError {
        code: "invalid_input".into(),
        message: message.into(),
    }
}

fn endpoint_for(data_dir: &Path) -> Endpoint {
    #[cfg(unix)]
    {
        Endpoint::unix(data_dir.join("control.sock"))
    }

    #[cfg(not(unix))]
    {
        let _ = data_dir;
        Endpoint::unix("piettro-control.disabled")
    }
}

fn new_token() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn cli_path() -> PathBuf {
    if let Ok(path) = std::env::var(ENV_CLI)
        && !path.is_empty()
    {
        return PathBuf::from(path);
    }

    let cli_name = if cfg!(windows) {
        "piettro.exe"
    } else {
        "piettro"
    };
    let manifest = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    let mut candidates = vec![
        manifest.join("target").join("debug").join(cli_name),
        manifest.join("target").join("release").join(cli_name),
    ];
    if let Some(parent) = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
    {
        candidates.push(parent.join(cli_name));
    }
    for candidate in candidates {
        if candidate.is_file() {
            return candidate;
        }
    }

    PathBuf::from(cli_name)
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
            let mut limited = BufReader::new((&mut reader).take((MAX_REQUEST_BYTES + 1) as u64));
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
            Ok(request) => dispatch(&request, &token, Some(&context)),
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

fn dispatch(request: &ControlRequest, token: &str, context: Option<&Context>) -> ControlResponse {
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
        ControlCommand::ListNodes => match context {
            Some(context) => list_nodes(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::CreateTerminal => match context {
            Some(context) => create_terminal(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::ListEdges => match context {
            Some(context) => list_edges(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::CreateEdge => match context {
            Some(context) => create_edge(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::DeleteEdge => match context {
            Some(context) => delete_edge(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::ListTerminals => match context {
            Some(context) => list_terminals(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::NoteList
        | ControlCommand::NoteGet
        | ControlCommand::NoteSet
        | ControlCommand::NoteCreate => match context {
            Some(context) => notes(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::Tell => match context {
            Some(context) => tell_with(context, request, |event, payload| {
                context.emit(event, payload)
            }),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::Inbox => match context {
            Some(context) => inbox(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
        ControlCommand::Reply => match context {
            Some(context) => reply(context, request),
            None => {
                ControlResponse::error(request.id.clone(), "internal", "control bridge unavailable")
            }
        },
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
        return Err(ControlError {
            code: "workspace_mismatch".into(),
            message: "the request workspace does not match the open workspace".into(),
        });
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
        let mut graphs = context
            .graphs
            .lock()
            .map_err(|_| internal_error("the graph cache is unavailable"))?;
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
    ControlResponse {
        id: request.id.clone(),
        ok: false,
        result: None,
        error: Some(error),
    }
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
        "provider": provider,
        "name": params.name,
        "workspaceId": request.workspace_id,
    });
    let value = match context.request_frontend_with(
        CREATE_TERMINAL_EVENT,
        payload,
        Duration::from_secs(CANVAS_TIMEOUT_SECS),
        emit,
    ) {
        Ok(value) => value,
        Err(error) => {
            return ControlResponse {
                id: request.id.clone(),
                ok: false,
                result: None,
                error: Some(error),
            };
        }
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
        provider,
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

    ControlResponse::ok(
        request.id.clone(),
        json!({ "nodeId": node_id, "sessionId": session.id }),
    )
}

fn list_edges(context: &Context, request: &ControlRequest) -> ControlResponse {
    list_edges_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn list_edges_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let (_, edges) = match request_snapshot(context, request, emit) {
        Ok(snapshot) => snapshot,
        Err(error) => return control_failure(request, error),
    };
    ControlResponse::ok(request.id.clone(), json!(edges))
}

fn create_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    create_edge_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn create_edge_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let params: CreateEdgeParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    if params.source.trim().is_empty() || params.target.trim().is_empty() {
        return control_failure(request, invalid_input("source and target are required"));
    }

    let payload = json!({
        "workspaceId": request.workspace_id,
        "params": {
            "source": params.source,
            "target": params.target,
            "sourceHandle": params.source_handle,
            "targetHandle": params.target_handle,
        },
    });
    let value = match context.request_frontend_with(
        CREATE_EDGE_EVENT,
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
        let mut graphs = match context.graphs.lock() {
            Ok(graphs) => graphs,
            Err(_) => {
                return control_failure(request, internal_error("the graph cache is unavailable"));
            }
        };
        if let Err(error) = graph::insert(&mut graphs, &request.workspace_id, edge.clone()) {
            return control_failure(request, error);
        }
    }

    ControlResponse::ok(request.id.clone(), json!({ "edgeId": edge.id }))
}

fn delete_edge(context: &Context, request: &ControlRequest) -> ControlResponse {
    delete_edge_with(context, request, |event, payload| {
        context.emit(event, payload)
    })
}

fn delete_edge_with<F>(context: &Context, request: &ControlRequest, emit: F) -> ControlResponse
where
    F: FnOnce(&str, Value) -> Result<(), String>,
{
    let params: DeleteEdgeParams = match serde_json::from_value(request.params.clone()) {
        Ok(params) => params,
        Err(error) => return control_failure(request, invalid_input(error.to_string())),
    };
    if params.id.trim().is_empty() {
        return control_failure(request, invalid_input("edge id is required"));
    }

    let payload = json!({
        "workspaceId": request.workspace_id,
        "edgeId": params.id,
    });
    let value = match context.request_frontend_with(
        DELETE_EDGE_EVENT,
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
    let edge_id = match value.get("edgeId").and_then(Value::as_str) {
        Some(edge_id) => edge_id.to_string(),
        None => return control_failure(request, invalid_input("the canvas returned no edge id")),
    };

    {
        let mut graphs = match context.graphs.lock() {
            Ok(graphs) => graphs,
            Err(_) => {
                return control_failure(request, internal_error("the graph cache is unavailable"));
            }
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
    let Some(value) = value else {
        return Ok(None);
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > max_chars {
        return Err(invalid_input(format!(
            "{field} must be at most {max_chars} characters"
        )));
    }
    if trimmed.chars().any(char::is_control) {
        return Err(invalid_input(format!(
            "{field} must not contain control characters"
        )));
    }
    Ok(Some(trimmed.to_string()))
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

fn session_id_or_env(value: Option<&str>, missing: &str) -> Result<String, ControlError> {
    let session_id = value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| env::var(ENV_SESSION).ok());
    session_id.ok_or_else(|| invalid_input(missing))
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
    let from_id = match session_id_or_env(
        params.from.as_deref(),
        "the sender session id is missing; set PIETTRO_SESSION_ID",
    ) {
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
    let session_id = match session_id_or_env(
        params.session.as_deref(),
        "the session id is missing; set PIETTRO_SESSION_ID",
    ) {
        Ok(session_id) => session_id,
        Err(error) => return control_failure(request, error),
    };
    let session = match resolve_session(context, &session_id, &request.workspace_id) {
        Ok(session) => session,
        Err(error) => return control_failure(request, error),
    };
    let messages = match context.mailboxes.lock() {
        Ok(mut mailboxes) => mailboxes.remove(&session.id).unwrap_or_default(),
        Err(_) => {
            return control_failure(request, internal_error("the inbox is unavailable"));
        }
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
    let mut waiters = match context.waiters.lock() {
        Ok(waiters) => waiters,
        Err(_) => return control_failure(request, internal_error("the waiters are unavailable")),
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
        return Ok(());
    };
    let graphs = context
        .graphs
        .lock()
        .map_err(|_| internal_error("the graph cache is unavailable"))?;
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
    if let Ok(mut waiters) = context.waiters.lock() {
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
    if let Ok(mut waiters) = context.waiters.lock() {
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

    if let Ok(mut mailboxes) = context.mailboxes.lock() {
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
    let Some(value) = value else {
        return Ok(None);
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    if trimmed.chars().count() > max {
        return Err(AppError::InvalidInput(format!(
            "{field} must be at most {max} characters"
        )));
    }
    if trimmed
        .chars()
        .any(|character| character.is_control() && !matches!(character, '\n' | '\r' | '\t'))
    {
        return Err(AppError::InvalidInput(format!(
            "{field} must not contain control characters"
        )));
    }
    Ok(Some(trimmed.to_string()))
}

fn workspace_mismatch(request: &ControlRequest) -> ControlResponse {
    ControlResponse::error(
        request.id.clone(),
        "workspace_mismatch",
        "the request workspace does not match the open workspace",
    )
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
mod tests {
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
        };
        (context, workspace.id)
    }

    #[test]
    fn ping_round_trips_over_the_control_channel() {
        let dir = test_dir();
        let workspaces = WorkspaceRepo::new(Db::open_in_memory().unwrap());
        let control =
            AppControl::start::<tauri::Wry>(&dir, None, TerminalManager::new(), workspaces);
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
        let request = request(ControlCommand::Ping, Value::Null);
        let response = dispatch(&request, "right", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "unauthorized");
    }

    #[test]
    fn dispatch_requires_a_workspace_id() {
        let mut request = request(ControlCommand::Ping, Value::Null);
        request.workspace_id = " ".into();
        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "invalid_input");
    }

    #[test]
    fn list_nodes_requires_an_app_bridge() {
        let request = request(ControlCommand::ListNodes, Value::Null);
        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "internal");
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
        let response = dispatch(&request, "token", Some(&context));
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
        let response = dispatch(&request, "token", Some(&context));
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
        let response = dispatch(&request, "token", Some(&context));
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
                "name": payload["name"].clone(),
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
        assert!(
            matches!(error, ClientError::Remote { ref code, .. } if code == "workspace_mismatch")
        );

        terminals.shutdown_all();
        control_slot.lock().unwrap().take().unwrap().shutdown();
        let _ = fs::remove_dir_all(&dir);
    }
}
