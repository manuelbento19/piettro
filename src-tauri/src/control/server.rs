use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use piettro_control::protocol::{ControlRequest, ControlResponse, MAX_REQUEST_BYTES};
use piettro_control::transport::{
    Listener, ListenerNonblockingMode, LocalSocketListener, LocalSocketStream,
};
use piettro_control::{ControlError, Endpoint, transport};
use serde_json::Value;
use tauri::{AppHandle, Emitter, Runtime};
use uuid::Uuid;

use super::bridge::{Context, EmitterFn};
use super::dispatch::dispatch;
use super::graph::GraphCache;
use crate::repositories::workspace::WorkspaceRepo;
use crate::terminal::TerminalManager;

const ACCEPT_POLL_INTERVAL: Duration = Duration::from_millis(20);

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
            pending: Mutex::new(std::collections::HashMap::new()),
            mailboxes: Mutex::new(std::collections::HashMap::new()),
            waiters: Mutex::new(std::collections::HashMap::new()),
            workflow_started: Mutex::new(std::collections::HashSet::new()),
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

#[cfg(test)]
use super::canvas::CREATE_TERMINAL_EVENT;
#[cfg(test)]
use super::canvas::{create_terminal_with, list_nodes_with};
#[cfg(test)]
use super::messaging::{
    ensure_connected, inbox, register_waiter, reply, resolve_session, tell_with, unregister_waiter,
};
#[cfg(test)]
use super::notes::notes_with;
#[cfg(test)]
use super::validation::MAX_NAME_LEN;
#[cfg(test)]
use crate::errors::AppError;
#[cfg(test)]
use crate::terminal::SessionKind;
#[cfg(test)]
use piettro_control::ControlCommand;
#[cfg(test)]
use piettro_control::protocol::MAX_NOTE_BYTES;
#[cfg(test)]
use serde_json::json;
#[cfg(test)]
use std::collections::{HashMap, HashSet};

#[cfg(test)]
#[path = "../__tests__/control_server.rs"]
mod tests;
