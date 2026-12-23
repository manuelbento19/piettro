use std::collections::{HashMap, HashSet};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use piettro_control::ControlError;
use serde_json::{Value, json};
use uuid::Uuid;

use super::graph::GraphCache;
use crate::repositories::workspace::WorkspaceRepo;
use crate::terminal::TerminalManager;

const ANALYTICS_EVENT: &str = "control:analytics";

pub(super) type EmitterFn = Box<dyn Fn(&str, Value) -> Result<(), String> + Send + Sync>;

pub(super) struct Context {
    pub(super) emitter: Option<EmitterFn>,
    pub(super) terminals: TerminalManager,
    pub(super) workspaces: WorkspaceRepo,
    pub(super) graphs: Mutex<GraphCache>,
    pub(super) pending: Mutex<HashMap<String, Pending>>,
    pub(super) mailboxes: Mutex<HashMap<String, Vec<StoredMessage>>>,
    pub(super) waiters: Mutex<HashMap<String, Waiter>>,
    pub(super) workflow_started: Mutex<HashSet<String>>,
}

pub(super) struct Waiter {
    pub(super) workspace_id: String,
    pub(super) recipient: String,
    pub(super) sender: mpsc::Sender<String>,
}

#[derive(Debug, Clone)]
pub(super) struct StoredMessage {
    pub(super) id: String,
    pub(super) from: String,
    pub(super) text: String,
}

pub(super) struct Pending {
    pub(super) sender: mpsc::Sender<FrontendResponse>,
}

pub(super) struct FrontendResponse {
    pub(super) result: Option<Value>,
    pub(super) error: Option<ControlError>,
}

impl Context {
    pub(super) fn respond(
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

    pub(super) fn emit_analytics(&self, name: &str, props: Value) {
        if let Err(error) = self.emit(ANALYTICS_EVENT, json!({ "name": name, "props": props })) {
            log::debug!("analytics emit skipped ({name}): {error}");
        }
    }

    pub(super) fn emit_workflow_started_once(&self, workspace_id: &str) {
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

    pub(super) fn emit(&self, event: &str, payload: Value) -> Result<(), String> {
        let emitter = self
            .emitter
            .as_ref()
            .ok_or_else(|| "control bridge unavailable".to_string())?;
        emitter(event, payload)
    }

    pub(super) fn request_frontend(
        &self,
        event: &str,
        payload: Value,
        timeout: Duration,
    ) -> Result<Value, ControlError> {
        self.request_frontend_with(event, payload, timeout, |event, payload| {
            self.emit(event, payload)
        })
    }

    pub(super) fn request_frontend_with<F>(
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

pub(super) fn internal_error(message: impl Into<String>) -> ControlError {
    ControlError {
        code: "internal".into(),
        message: message.into(),
    }
}

pub(super) fn lock<'a, T>(
    mutex: &'a Mutex<T>,
    message: &str,
) -> Result<MutexGuard<'a, T>, ControlError> {
    mutex
        .lock()
        .map_err(|_| internal_error(format!("{message}: lock poisoned")))
}
