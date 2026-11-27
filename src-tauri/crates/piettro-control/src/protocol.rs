use std::fmt;

use serde::{Deserialize, Serialize};

pub const ENV_ENDPOINT: &str = "PIETTRO_CONTROL_ENDPOINT";
pub const ENV_TOKEN: &str = "PIETTRO_CONTROL_TOKEN";
pub const ENV_CLI: &str = "PIETTRO_CLI";
pub const ENV_SESSION: &str = "PIETTRO_SESSION_ID";
pub const ENV_WORKSPACE: &str = "PIETTRO_WORKSPACE_ID";

pub const MAX_REQUEST_BYTES: usize = 64 * 1024;
pub const MAX_SESSIONS: usize = 16;
pub const MAX_MESSAGE_BYTES: usize = 8 * 1024;
pub const MAX_NOTE_BYTES: usize = 32 * 1024;
pub const MAX_INBOX: usize = 64;
pub const MAX_NOTE_TITLE_CHARS: usize = 500;
pub const CANVAS_TIMEOUT_SECS: u64 = 5;
pub const REPLY_TIMEOUT_SECS: u64 = 30;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ControlCommand {
    Ping,
    ListTerminals,
    ListNodes,
    CreateTerminal,
    ListEdges,
    CreateEdge,
    DeleteEdge,
    NoteList,
    NoteGet,
    NoteSet,
    NoteCreate,
    Tell,
    Inbox,
    Reply,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlRequest {
    pub token: String,
    pub id: String,
    pub workspace_id: String,
    pub command: ControlCommand,
    #[serde(default)]
    pub params: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ControlError {
    pub code: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ControlResponse {
    pub id: String,
    pub ok: bool,
    pub result: Option<serde_json::Value>,
    pub error: Option<ControlError>,
}

impl ControlResponse {
    pub fn ok(id: String, result: serde_json::Value) -> Self {
        Self {
            id,
            ok: true,
            result: Some(result),
            error: None,
        }
    }

    pub fn error(id: String, code: &str, message: impl Into<String>) -> Self {
        Self {
            id,
            ok: false,
            result: None,
            error: Some(ControlError {
                code: code.into(),
                message: message.into(),
            }),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CreateTerminalParams {
    pub provider: Option<String>,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateEdgeParams {
    pub source: String,
    pub target: String,
    #[serde(default)]
    pub source_handle: Option<String>,
    #[serde(default)]
    pub target_handle: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeleteEdgeParams {
    pub id: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteIdParams {
    pub id: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteSetParams {
    pub id: String,
    pub content: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteCreateParams {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub content: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TellParams {
    pub target: String,
    pub message: String,
    #[serde(default)]
    pub from: Option<String>,
    #[serde(default)]
    pub wait: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyParams {
    pub id: String,
    pub message: String,
    #[serde(default)]
    pub from: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InboxParams {
    #[serde(default)]
    pub session: Option<String>,
}

#[derive(Debug, Clone, Copy)]
pub struct CommandBrief {
    pub command: &'static str,
    pub usage: &'static str,
    pub description: &'static str,
}

pub const COMMANDS: &[CommandBrief] = &[
    CommandBrief {
        command: "ping",
        usage: "piettro <workspace-id> ping",
        description: "Check whether the control channel is reachable",
    },
    CommandBrief {
        command: "terminals",
        usage: "piettro <workspace-id> terminals",
        description: "List live terminal sessions with ids and node attachment",
    },
    CommandBrief {
        command: "nodes",
        usage: "piettro <workspace-id> nodes",
        description: "List canvas nodes with live session ids",
    },
    CommandBrief {
        command: "spawn",
        usage: "piettro <workspace-id> spawn [--provider <name>] [--name <title>]",
        description: "Create a terminal or agent node",
    },
    CommandBrief {
        command: "edges",
        usage: "piettro <workspace-id> edges",
        description: "List reconciled graph edges",
    },
    CommandBrief {
        command: "connect",
        usage: "piettro <workspace-id> connect <source> <target>",
        description: "Create an edge between two nodes",
    },
    CommandBrief {
        command: "disconnect",
        usage: "piettro <workspace-id> disconnect <edge-id>",
        description: "Delete an edge by id",
    },
    CommandBrief {
        command: "note",
        usage: "piettro <workspace-id> note list|get <id>|set <id> <content>|new [--title <title>] [--color <color>] [--content <content>]",
        description: "List, read, edit, or create canvas notes",
    },
    CommandBrief {
        command: "tell",
        usage: "piettro <workspace-id> tell <node-or-session-id> <message> [--wait]",
        description: "Send a message to another agent; --wait waits for a reply",
    },
    CommandBrief {
        command: "inbox",
        usage: "piettro <workspace-id> inbox",
        description: "List messages for this session",
    },
    CommandBrief {
        command: "reply",
        usage: "piettro <workspace-id> reply <message-id> <message>",
        description: "Reply to a message; the original sender receives it",
    },
    CommandBrief {
        command: "help",
        usage: "piettro help",
        description: "Show this help text",
    },
];

pub fn capability_brief() -> String {
    let commands = COMMANDS
        .iter()
        .map(|brief| format!("- {}: {}", brief.usage, brief.description))
        .collect::<Vec<_>>()
        .join("\n");
    format!(
        "You are in a PiettRO canvas session.\n\
         Your session id is in {ENV_SESSION} and the workspace id is in {ENV_WORKSPACE}.\n\
         Use the piettro CLI to inspect and change the canvas and to coordinate with other agents.\n\
         Pass the workspace id explicitly, for example: piettro \"$PIETTRO_WORKSPACE_ID\" nodes.\n\
         Nodes must be connected by an edge before agents can message each other.\n\n\
         Available commands:\n{commands}"
    )
}

impl fmt::Display for ControlCommand {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let command = match self {
            Self::Ping => "ping",
            Self::ListTerminals => "list_terminals",
            Self::ListNodes => "list_nodes",
            Self::CreateTerminal => "create_terminal",
            Self::ListEdges => "list_edges",
            Self::CreateEdge => "create_edge",
            Self::DeleteEdge => "delete_edge",
            Self::NoteList => "note_list",
            Self::NoteGet => "note_get",
            Self::NoteSet => "note_set",
            Self::NoteCreate => "note_create",
            Self::Tell => "tell",
            Self::Inbox => "inbox",
            Self::Reply => "reply",
        };
        formatter.write_str(command)
    }
}

#[cfg(test)]
mod tests {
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
            assert!(text.contains(command.usage));
        }
    }
}
