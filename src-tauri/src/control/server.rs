use std::collections::HashMap;
use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use piettro_control::protocol::{
    CANVAS_TIMEOUT_SECS, ControlRequest, ControlResponse, CreateTerminalParams, ENV_CLI,
    MAX_REQUEST_BYTES, MAX_SESSIONS,
};
use piettro_control::transport::{
    Listener, ListenerNonblockingMode, LocalSocketListener, LocalSocketStream,
};
use piettro_control::{ControlCommand, ControlError, Endpoint, transport};
use serde_json::{Value, json};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::domain::agent_preset::{AgentLaunchConfig, validate_config, validate_provider};
use crate::errors::AppError;
use crate::terminal::TerminalManager;

const ACCEPT_POLL_INTERVAL: Duration = Duration::from_millis(20);
const SNAPSHOT_EVENT: &str = "control:snapshot";
const CREATE_TERMINAL_EVENT: &str = "control:create-terminal";
const MAX_NAME_LEN: usize = 80;
const MAX_ROLE_NAME_LEN: usize = 60;
const MAX_ROLE_TEXT_LEN: usize = 8_000;
const MAX_STYLE_LEN: usize = 40;

pub struct AppControl {
    inner: Option<Inner>,
}

struct Inner {
    endpoint: Endpoint,
    #[allow(dead_code)]
    token: String,
    stop: Arc<AtomicBool>,
    thread: Mutex<Option<JoinHandle<()>>>,
    context: Arc<Context>,
}

struct Context {
    app: Option<AppHandle>,
    terminals: TerminalManager,
    pending: Mutex<HashMap<String, Pending>>,
    #[allow(dead_code)]
    active_workspace: Mutex<Option<String>>,
}

struct Pending {
    sender: mpsc::Sender<FrontendResponse>,
}

struct FrontendResponse {
    result: Option<Value>,
    error: Option<ControlError>,
}

impl AppControl {
    pub fn start(data_dir: &Path, app: Option<AppHandle>, terminals: TerminalManager) -> Self {
        let endpoint = endpoint_for(data_dir);
        let token = new_token();
        crate::logging::register_secret(&token);
        terminals.set_control_env(&endpoint.to_string(), &token, &cli_path());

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
            app,
            terminals,
            pending: Mutex::new(HashMap::new()),
            active_workspace: Mutex::new(None),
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
                token,
                stop,
                thread: Mutex::new(Some(thread)),
                context,
            }),
        }
    }

    #[allow(dead_code)]
    pub fn enabled(&self) -> bool {
        self.inner.is_some()
    }

    #[allow(dead_code)]
    pub fn endpoint(&self) -> Option<&Endpoint> {
        self.inner.as_ref().map(|inner| &inner.endpoint)
    }

    #[allow(dead_code)]
    pub fn token(&self) -> Option<&str> {
        self.inner.as_ref().map(|inner| inner.token.as_str())
    }

    pub fn set_active_workspace(&self, workspace_id: Option<String>) {
        let Some(inner) = self.inner.as_ref() else {
            return;
        };
        if let Ok(mut active) = inner.context.active_workspace.lock() {
            *active = workspace_id;
        }
    }

    pub fn respond(
        &self,
        request_id: &str,
        result: Option<Value>,
        error: Option<ControlError>,
    ) -> bool {
        let Some(inner) = self.inner.as_ref() else {
            return false;
        };

        let pending = inner
            .context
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
    fn request_frontend(&self, event: &str, payload: Value) -> Result<Value, ControlError> {
        let app = self
            .app
            .as_ref()
            .ok_or_else(|| internal_error("control bridge unavailable"))?;
        self.request_frontend_with(
            event,
            payload,
            Duration::from_secs(CANVAS_TIMEOUT_SECS),
            |event, payload| app.emit(event, payload).map_err(|error| error.to_string()),
        )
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

fn endpoint_for(data_dir: &Path) -> Endpoint {
    #[cfg(unix)]
    {
        Endpoint::unix(data_dir.join("control.sock"))
    }

    #[cfg(windows)]
    {
        let _ = data_dir;
        Endpoint::pipe(format!(r"\\.\pipe\piettro-{}", Uuid::new_v4().simple()))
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
        "piettro-cli.exe"
    } else {
        "piettro-cli"
    };
    let fallback_name = if cfg!(windows) {
        "piettro.exe"
    } else {
        "piettro"
    };
    let mut candidates = vec![
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("binaries")
            .join(cli_name),
    ];
    if let Some(parent) = std::env::current_exe()
        .ok()
        .and_then(|path| path.parent().map(Path::to_path_buf))
    {
        candidates.push(parent.join(cli_name));
        candidates.push(parent.join(fallback_name));
    }
    for candidate in candidates {
        if candidate.is_file() {
            return candidate;
        }
    }

    PathBuf::from(fallback_name)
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
        match reader.read_line(&mut line) {
            Ok(0) => return,
            Ok(_) if line.len() > MAX_REQUEST_BYTES => {
                let response = ControlResponse::error(
                    "",
                    "payload_too_large",
                    format!("request exceeds {MAX_REQUEST_BYTES} bytes"),
                );
                let _ = write_response(&mut reader, &response);
                return;
            }
            Ok(_) => {}
            Err(error) => {
                log::debug!("control connection read failed: {error}");
                return;
            }
        }

        let response = match serde_json::from_str::<ControlRequest>(&line) {
            Ok(request) => dispatch(&request, &token, Some(&context)),
            Err(error) => ControlResponse::error("", "bad_request", error.to_string()),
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
        ControlCommand::CreateTerminal => create_terminal(context, request),
        command => ControlResponse::error(
            request.id.clone(),
            "unsupported",
            format!("{command:?} is not implemented yet"),
        ),
    }
}

fn list_nodes(context: &Context, request: &ControlRequest) -> ControlResponse {
    let value = match context.request_frontend(SNAPSHOT_EVENT, json!({})) {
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
    if workspace_id.is_none_or(str::is_empty) {
        return ControlResponse::error(request.id.clone(), "no_workspace", "no workspace is open");
    }

    let Some(nodes) = value
        .get("snapshot")
        .and_then(|snapshot| snapshot.get("nodes"))
        .and_then(Value::as_array)
    else {
        return ControlResponse::error(
            request.id.clone(),
            "internal",
            "the canvas snapshot is invalid",
        );
    };

    let mut result = Vec::with_capacity(nodes.len());
    for node in nodes {
        let mut node = node.clone();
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

fn create_terminal(context: Option<&Context>, request: &ControlRequest) -> ControlResponse {
    let params = match validated_create_params(&request.params) {
        Ok(params) => params,
        Err(error) => return control_error_response(request, error),
    };

    let Some(context) = context else {
        return ControlResponse::error(
            request.id.clone(),
            "internal",
            "control bridge unavailable",
        );
    };

    if context.terminals.list().len() >= MAX_SESSIONS {
        return ControlResponse::error(
            request.id.clone(),
            "limit_exceeded",
            format!("at most {MAX_SESSIONS} sessions can run at once"),
        );
    }

    let value = match context.request_frontend(CREATE_TERMINAL_EVENT, params) {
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

    let Some(node_id) = value.get("nodeId").and_then(Value::as_str) else {
        return ControlResponse::error(
            request.id.clone(),
            "internal",
            "the canvas returned an invalid node id",
        );
    };

    let mut result = json!({ "nodeId": node_id });
    if let Some(session) = context.terminals.find_by_node(node_id) {
        result["sessionId"] = json!(session.id);
    }
    ControlResponse::ok(request.id.clone(), result)
}

fn validated_create_params(params: &Value) -> Result<Value, AppError> {
    let params: CreateTerminalParams = serde_json::from_value(params.clone())
        .map_err(|error| AppError::InvalidInput(error.to_string()))?;

    let provider = params
        .provider
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(validate_provider)
        .transpose()?;
    let config = validate_config(&AgentLaunchConfig {
        model: params.model.clone(),
        agent: params.agent.clone(),
    })?;

    let name = validate_text("name", params.name.as_deref(), MAX_NAME_LEN)?;
    let role_name = validate_text("roleName", params.role_name.as_deref(), MAX_ROLE_NAME_LEN)?;
    let role_text = validate_text("roleText", params.role_text.as_deref(), MAX_ROLE_TEXT_LEN)?;
    let icon = validate_text("icon", params.icon.as_deref(), MAX_STYLE_LEN)?;
    let accent = validate_text("accent", params.accent.as_deref(), MAX_STYLE_LEN)?;

    if let Some(icon) = &icon
        && ![
            "folder",
            "code",
            "globe",
            "rocket",
            "flask-conical",
            "book-open",
            "terminal",
            "layers",
        ]
        .contains(&icon.as_str())
    {
        return Err(AppError::InvalidInput(format!("unknown icon: {icon}")));
    }
    if let Some(accent) = &accent
        && ![
            "cobalt", "violet", "emerald", "teal", "amber", "rose", "sky", "slate",
        ]
        .contains(&accent.as_str())
    {
        return Err(AppError::InvalidInput(format!("unknown accent: {accent}")));
    }

    Ok(json!({
        "provider": provider,
        "name": name,
        "roleName": role_name,
        "roleText": role_text,
        "model": config.model,
        "agent": config.agent,
        "icon": icon,
        "accent": accent,
    }))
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

    use piettro_control::Client;

    use super::*;

    fn test_dir() -> std::path::PathBuf {
        #[cfg(unix)]
        let root = std::path::PathBuf::from("/tmp");
        #[cfg(not(unix))]
        let root = std::env::temp_dir();

        let path = root.join(format!("piettro-app-control-{}", Uuid::new_v4().simple()));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn ping_round_trips_over_the_control_channel() {
        let dir = test_dir();
        let control = AppControl::start(&dir, None, TerminalManager::new());
        assert!(control.enabled());

        let endpoint = control.endpoint().unwrap().clone();
        let token = control.token().unwrap().to_string();
        let mut client = Client::connect(&endpoint, token).unwrap();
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
        let request = ControlRequest {
            token: "wrong".into(),
            id: "req-1".into(),
            command: ControlCommand::Ping,
            params: serde_json::Value::Null,
        };

        let response = dispatch(&request, "right", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "unauthorized");
    }

    #[test]
    fn unimplemented_commands_are_reported() {
        let request = ControlRequest {
            token: "token".into(),
            id: "req-1".into(),
            command: ControlCommand::ListTerminals,
            params: serde_json::Value::Null,
        };

        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "unsupported");
    }

    #[test]
    fn list_nodes_requires_an_app_bridge() {
        let request = ControlRequest {
            token: "token".into(),
            id: "req-1".into(),
            command: ControlCommand::ListNodes,
            params: serde_json::Value::Null,
        };

        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "internal");
    }

    #[test]
    fn spawn_rejects_an_unknown_provider() {
        let request = ControlRequest {
            token: "token".into(),
            id: "req-1".into(),
            command: ControlCommand::CreateTerminal,
            params: json!({ "provider": "not-a-provider" }),
        };

        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "invalid_input");
    }

    #[test]
    fn spawn_rejects_unsafe_model_arguments() {
        let request = ControlRequest {
            token: "token".into(),
            id: "req-1".into(),
            command: ControlCommand::CreateTerminal,
            params: json!({ "provider": "opencode", "model": "--unsafe" }),
        };

        let response = dispatch(&request, "token", None);
        assert!(!response.ok);
        assert_eq!(response.error.unwrap().code, "invalid_input");
    }

    #[test]
    fn spawn_times_out_when_the_canvas_does_not_answer() {
        let context = Context {
            app: None,
            terminals: TerminalManager::new(),
            pending: Mutex::new(HashMap::new()),
            active_workspace: Mutex::new(None),
        };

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
    }
}
