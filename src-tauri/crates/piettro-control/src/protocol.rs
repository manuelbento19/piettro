use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Environment variable holding the platform-specific control endpoint.
pub const ENV_ENDPOINT: &str = "PIETTRO_CONTROL_ENDPOINT";
/// Environment variable holding the per-run authentication token.
pub const ENV_TOKEN: &str = "PIETTRO_CONTROL_TOKEN";
/// Environment variable naming the session that is running the CLI.
pub const ENV_SESSION: &str = "PIETTRO_SESSION_ID";
/// Environment variable holding the public CLI path.
pub const ENV_CLI: &str = "PIETTRO_CLI";
/// Environment variable carrying the control capability brief to sessions.
pub const ENV_CAPABILITIES: &str = "PIETTRO_CAPABILITIES";

/// Maximum length of one newline-delimited request.
pub const MAX_REQUEST_BYTES: usize = 128 * 1024;
/// Maximum message delivered by `tell`.
pub const MAX_MESSAGE_BYTES: usize = 8 * 1024;
/// Maximum note body accepted by `note set` and `note new`.
pub const MAX_NOTE_BYTES: usize = 32 * 1024;
/// Maximum messages retained in one session's inbox.
pub const MAX_INBOX: usize = 64;
/// Maximum live sessions in the application.
pub const MAX_SESSIONS: usize = 16;
/// Maximum concurrent control connections.
pub const MAX_CONTROL_CONNECTIONS: usize = 16;
/// Seconds to wait for the canvas to answer a mediated request.
pub const CANVAS_TIMEOUT_SECS: u64 = 30;
/// Seconds to wait for a `tell --wait` reply.
pub const TELL_TIMEOUT_SECS: u64 = 60;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ControlCommand {
    Ping,
    ListTerminals,
    ListNodes,
    CreateTerminal,
    Connect,
    Disconnect,
    Tell,
    Inbox,
    Reply,
    NoteList,
    NoteGet,
    NoteSet,
    NoteCreate,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlRequest {
    pub token: String,
    pub id: String,
    pub command: ControlCommand,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlResponse {
    pub id: String,
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<ControlError>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ControlError {
    pub code: String,
    pub message: String,
}

impl ControlResponse {
    pub fn ok(id: impl Into<String>, result: Value) -> Self {
        Self {
            id: id.into(),
            ok: true,
            result: Some(result),
            error: None,
        }
    }

    pub fn error(id: impl Into<String>, code: &str, message: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            ok: false,
            result: None,
            error: Some(ControlError {
                code: code.to_string(),
                message: message.into(),
            }),
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTerminalParams {
    #[serde(default)]
    pub provider: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub role_name: Option<String>,
    #[serde(default)]
    pub role_text: Option<String>,
    #[serde(default)]
    pub model: Option<String>,
    #[serde(default)]
    pub agent: Option<String>,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub accent: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectParams {
    pub source: String,
    pub target: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TellParams {
    pub target: String,
    pub message: String,
    #[serde(default)]
    pub from: Option<String>,
    #[serde(default)]
    pub wait: bool,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReplyParams {
    pub id: String,
    pub message: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InboxParams {
    #[serde(default)]
    pub session: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteIdParams {
    pub id: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteSetParams {
    pub id: String,
    pub content: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteCreateParams {
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
    #[serde(default)]
    pub content: Option<String>,
}

pub struct CommandDoc {
    pub usage: &'static str,
    pub summary: &'static str,
}

pub const COMMANDS: &[CommandDoc] = &[
    CommandDoc {
        usage: "piettro ping",
        summary: "check the control channel",
    },
    CommandDoc {
        usage: "piettro terminals",
        summary: "list the live terminal sessions",
    },
    CommandDoc {
        usage: "piettro nodes",
        summary: "list canvas nodes and their live sessions",
    },
    CommandDoc {
        usage: "piettro spawn [options]",
        summary: "add a terminal or agent to the canvas",
    },
    CommandDoc {
        usage: "piettro connect <source> <target>",
        summary: "draw a link between two canvas nodes",
    },
    CommandDoc {
        usage: "piettro disconnect <source> <target>",
        summary: "remove the link between two canvas nodes",
    },
    CommandDoc {
        usage: "piettro tell <session> <message>",
        summary: "send a message to another agent's session",
    },
    CommandDoc {
        usage: "piettro inbox",
        summary: "list messages addressed to this session",
    },
    CommandDoc {
        usage: "piettro reply <message-id> <message>",
        summary: "answer a tell that used --wait",
    },
    CommandDoc {
        usage: "piettro note list",
        summary: "list the notes on the open canvas",
    },
    CommandDoc {
        usage: "piettro note get <id>",
        summary: "print a note's content",
    },
    CommandDoc {
        usage: "piettro note set <id> <content>",
        summary: "replace a note's content",
    },
    CommandDoc {
        usage: "piettro note new [options]",
        summary: "add a note to the canvas",
    },
    CommandDoc {
        usage: "piettro help",
        summary: "show this help",
    },
];

pub fn capability_brief() -> String {
    let mut brief = String::from(
        "## Talking to Piettro (`piettro`)\n\n\
         You run inside Piettro. The `piettro` command lets you act on the canvas \
         and coordinate with other agents:\n\n",
    );

    for command in COMMANDS {
        brief.push_str(&format!("- `{}` — {}\n", command.usage, command.summary));
    }

    brief.push_str(
        "\nOutput is JSON on stdout; exit status is 0 on success and 1 on failure.\n\
         Only agent sessions can be messaged, and only when your canvas nodes are \
         connected. Canvas operations require an open workspace.\n",
    );
    brief
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn request_round_trips_as_json() {
        let request = ControlRequest {
            token: "token".into(),
            id: "req-1".into(),
            command: ControlCommand::CreateTerminal,
            params: json!({ "provider": "opencode", "name": "Reviewer" }),
        };

        let line = serde_json::to_string(&request).unwrap();
        assert!(line.contains(r#""command":"create_terminal""#));
        let parsed: ControlRequest = serde_json::from_str(&line).unwrap();
        assert_eq!(parsed.id, "req-1");
        assert_eq!(parsed.command, ControlCommand::CreateTerminal);
    }

    #[test]
    fn response_omits_absent_fields() {
        let ok =
            serde_json::to_value(ControlResponse::ok("req-1", json!({ "pong": true }))).unwrap();
        assert_eq!(ok["ok"], true);
        assert!(ok.get("error").is_none());

        let error = ControlResponse::error("req-2", "invalid_input", "bad input");
        let error = serde_json::to_value(error).unwrap();
        assert_eq!(error["error"]["code"], "invalid_input");
        assert!(error.get("result").is_none());
    }

    #[test]
    fn unknown_command_is_rejected() {
        let line = r#"{"token":"t","id":"1","command":"rm -rf /","params":{}}"#;
        assert!(serde_json::from_str::<ControlRequest>(line).is_err());
    }

    #[test]
    fn params_default_to_empty_values() {
        let params: CreateTerminalParams = serde_json::from_value(json!({})).unwrap();
        assert!(params.provider.is_none());
        assert!(params.name.is_none());

        let tell: TellParams =
            serde_json::from_value(json!({ "target": "s-1", "message": "hi" })).unwrap();
        assert!(!tell.wait);
        assert!(tell.from.is_none());
    }

    #[test]
    fn capability_brief_lists_every_command() {
        let brief = capability_brief();
        for command in COMMANDS {
            assert!(brief.contains(command.usage));
        }
    }
}
