use serde::Serialize;
use tauri::ipc::Channel;

/// Events streamed from a single terminal session over a dedicated IPC channel.
#[derive(Clone, Serialize)]
#[serde(
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    tag = "event",
    content = "data"
)]
pub enum TerminalEvent {
    Output {
        bytes: Vec<u8>,
    },
    Exit {
        code: Option<i32>,
        signal: Option<String>,
    },
    Error {
        message: String,
    },
}

/// Abstraction over the event destination for a session.
pub trait TerminalSink: Send + Sync + 'static {
    fn output(&self, bytes: &[u8]);
    fn exit(&self, code: Option<i32>, signal: Option<String>);
    fn error(&self, message: &str);
}

impl TerminalSink for Channel<TerminalEvent> {
    fn output(&self, bytes: &[u8]) {
        let _ = self.send(TerminalEvent::Output {
            bytes: bytes.to_vec(),
        });
    }

    fn exit(&self, code: Option<i32>, signal: Option<String>) {
        let _ = self.send(TerminalEvent::Exit { code, signal });
    }

    fn error(&self, message: &str) {
        let _ = self.send(TerminalEvent::Error {
            message: message.to_string(),
        });
    }
}

impl TerminalSink for () {
    fn output(&self, _bytes: &[u8]) {}

    fn exit(&self, _code: Option<i32>, _signal: Option<String>) {}

    fn error(&self, _message: &str) {}
}
