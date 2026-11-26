use std::fmt;

use serde::{Deserialize, Serialize};

pub const ENV_ENDPOINT: &str = "PIETTRO_CONTROL_ENDPOINT";
pub const ENV_TOKEN: &str = "PIETTRO_CONTROL_TOKEN";
pub const ENV_CLI: &str = "PIETTRO_CLI";

pub const MAX_REQUEST_BYTES: usize = 64 * 1024;
pub const MAX_SESSIONS: usize = 16;
pub const CANVAS_TIMEOUT_SECS: u64 = 5;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ControlCommand {
    Ping,
    ListNodes,
    CreateTerminal,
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
        command: "help",
        usage: "piettro help",
        description: "Show this help text",
    },
];

pub fn capability_brief() -> String {
    COMMANDS
        .iter()
        .map(|brief| brief.usage)
        .collect::<Vec<_>>()
        .join("\n")
}

impl fmt::Display for ControlCommand {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let command = match self {
            Self::Ping => "ping",
            Self::ListNodes => "list_nodes",
            Self::CreateTerminal => "create_terminal",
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

        assert_eq!(list.command, ControlCommand::ListNodes);
        assert_eq!(spawn.command, ControlCommand::CreateTerminal);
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
            "command": "connect",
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
