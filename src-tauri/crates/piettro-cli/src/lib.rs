use std::env;
use std::process::ExitCode;

use clap::{Parser, Subcommand};
use piettro_control::protocol::{COMMANDS, ENV_ENDPOINT, ENV_SESSION, ENV_TOKEN};
use piettro_control::{Client, ControlCommand, Endpoint};
use serde_json::{Value, json};

/// Whether the process should run as the CLI rather than open the desktop UI.
///
/// No arguments (or only GUI launch noise) opens the desktop app. `--gui`
/// always forces the desktop app. Anything else is treated as a CLI command.
pub fn is_cli_invocation(args: &[String]) -> bool {
    match args.iter().find(|arg| !arg.starts_with("-psn_")) {
        None => false,
        Some(first) => first != "--gui",
    }
}

#[derive(Parser)]
#[command(
    name = "piettro",
    version,
    about = "Command-line control client for Piettro.",
    disable_help_subcommand = true,
    subcommand_required = true
)]
struct Cli {
    workspace_id: String,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    /// Check whether the control channel is reachable
    Ping,
    /// List live terminal sessions
    Terminals,
    /// List canvas nodes with live session ids
    Nodes,
    /// Create a terminal or agent node
    Spawn {
        #[arg(long)]
        provider: Option<String>,
        #[arg(long)]
        name: Option<String>,
    },
    /// List reconciled graph edges
    Edges,
    /// Create an edge between two nodes
    Connect { source: String, target: String },
    /// Delete an edge by id
    Disconnect { id: String },
    /// List, read, edit, or create canvas notes
    Note {
        #[command(subcommand)]
        command: Option<NoteCommand>,
    },
    /// Send a message to another agent
    Tell {
        target: String,
        #[arg(required = true, num_args = 1..)]
        message: Vec<String>,
        #[arg(long)]
        wait: bool,
    },
    /// List messages for this session
    Inbox,
    /// Reply to a message
    Reply {
        id: String,
        #[arg(required = true, num_args = 1..)]
        message: Vec<String>,
    },
}

#[derive(Subcommand)]
enum NoteCommand {
    /// List canvas notes
    List,
    /// Read a note by id
    Get { id: String },
    /// Replace a note's content
    Set {
        id: String,
        #[arg(required = true, num_args = 1..)]
        content: Vec<String>,
    },
    /// Create a note
    New {
        #[arg(long)]
        title: Option<String>,
        #[arg(long)]
        color: Option<String>,
        #[arg(long)]
        content: Option<String>,
    },
}

/// Run the control CLI with the arguments after the program name.
pub fn run(args: &[String]) -> ExitCode {
    match run_inner(args) {
        Ok(Some(output)) => {
            println!(
                "{}",
                serde_json::to_string_pretty(&output).unwrap_or(Value::Null.to_string())
            );
            ExitCode::SUCCESS
        }
        Ok(None) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("{message}");
            ExitCode::FAILURE
        }
    }
}

fn run_inner(args: &[String]) -> Result<Option<Value>, String> {
    if args.is_empty() {
        print_help();
        return Ok(None);
    }

    if matches!(args[0].as_str(), "help" | "--help" | "-h") {
        print_help();
        return Ok(None);
    }
    if matches!(args[0].as_str(), "version" | "--version" | "-V") {
        println!("piettro {}", env!("CARGO_PKG_VERSION"));
        return Ok(None);
    }
    if args.len() < 2 || matches!(args[1].as_str(), "help" | "--help" | "-h") {
        print_help();
        return Ok(None);
    }

    let cli = match parse_cli(args) {
        Ok(cli) => cli,
        Err(error) if !error.use_stderr() => {
            print!("{error}");
            return Ok(None);
        }
        Err(error) => return Err(error.to_string().trim_end().to_string()),
    };

    let (control, params) = route(cli.command)?;
    let endpoint = env::var(ENV_ENDPOINT).map_err(|_| format!("{ENV_ENDPOINT} is not set"))?;
    let token = env::var(ENV_TOKEN).map_err(|_| format!("{ENV_TOKEN} is not set"))?;
    let endpoint: Endpoint = endpoint
        .parse::<Endpoint>()
        .map_err(|error| error.to_string())?;
    let mut client =
        Client::connect(&endpoint, token, &cli.workspace_id).map_err(|error| error.to_string())?;

    let result = client
        .request_ok(control, params)
        .map_err(|error| error.to_string())?;
    Ok(Some(result))
}

fn parse_cli(args: &[String]) -> Result<Cli, clap::Error> {
    let mut argv = vec!["piettro"];
    argv.extend(args.iter().map(String::as_str));
    Cli::try_parse_from(argv)
}

fn route(command: Command) -> Result<(ControlCommand, Value), String> {
    let routed = match command {
        Command::Ping => (ControlCommand::Ping, json!({})),
        Command::Terminals => (ControlCommand::ListTerminals, json!({})),
        Command::Nodes => (ControlCommand::ListNodes, json!({})),
        Command::Spawn { provider, name } => (
            ControlCommand::CreateTerminal,
            json!({ "provider": provider, "name": name }),
        ),
        Command::Edges => (ControlCommand::ListEdges, json!({})),
        Command::Connect { source, target } => (
            ControlCommand::CreateEdge,
            json!({ "source": source, "target": target }),
        ),
        Command::Disconnect { id } => (ControlCommand::DeleteEdge, json!({ "id": id })),
        Command::Note { command } => route_note(command.unwrap_or(NoteCommand::List))?,
        Command::Tell {
            target,
            message,
            wait,
        } => (
            ControlCommand::Tell,
            json!({
                "target": target,
                "message": message_text(message, "tell <id> <message> [--wait]")?,
                "from": env::var(ENV_SESSION).ok(),
                "wait": wait,
            }),
        ),
        Command::Inbox => (
            ControlCommand::Inbox,
            json!({ "session": env::var(ENV_SESSION).ok() }),
        ),
        Command::Reply { id, message } => (
            ControlCommand::Reply,
            json!({
                "id": id,
                "message": message_text(message, "reply <message-id> <message>")?,
                "from": env::var(ENV_SESSION).ok(),
            }),
        ),
    };
    Ok(routed)
}

fn route_note(command: NoteCommand) -> Result<(ControlCommand, Value), String> {
    match command {
        NoteCommand::List => Ok((ControlCommand::NoteList, json!({}))),
        NoteCommand::Get { id } => Ok((ControlCommand::NoteGet, json!({ "id": id }))),
        NoteCommand::Set { id, content } => Ok((
            ControlCommand::NoteSet,
            json!({
                "id": id,
                "content": message_text(content, "note set <id> <content>")?,
            }),
        )),
        NoteCommand::New {
            title,
            color,
            content,
        } => Ok((
            ControlCommand::NoteCreate,
            json!({ "title": title, "color": color, "content": content }),
        )),
    }
}

fn message_text(parts: Vec<String>, command: &str) -> Result<String, String> {
    let message = parts.join(" ").trim().to_string();
    if message.is_empty() {
        Err(usage(command))
    } else {
        Ok(message)
    }
}

fn usage(command: &str) -> String {
    format!("usage: piettro <workspace-id> {command}")
}

fn print_help() {
    println!("piettro control CLI");
    for brief in COMMANDS {
        println!("  {}", brief.usage);
        println!("      {}", brief.description);
    }
}

#[cfg(test)]
#[path = "../../../src/__tests__/cli.rs"]
mod tests;
