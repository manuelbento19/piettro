use std::env;
use std::process::ExitCode;

use piettro_control::protocol::{COMMANDS, capability_brief};
use piettro_control::{Client, ClientError, ControlCommand};

type CliResult<T> = Result<T, ClientError>;

#[derive(Debug, PartialEq, Eq)]
enum Command {
    Help,
    Version,
    Ping(String),
    Nodes(String),
    Spawn {
        workspace_id: String,
        provider: Option<String>,
        name: Option<String>,
    },
}

fn main() -> ExitCode {
    if let Err(error) = run() {
        eprintln!("piettro: {error}");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}

fn run() -> CliResult<()> {
    match parse_args(env::args().skip(1))? {
        Command::Help => {
            print_help();
            Ok(())
        }
        Command::Version => {
            println!("piettro {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        Command::Ping(workspace_id) => ping(&workspace_id),
        Command::Nodes(workspace_id) => nodes(&workspace_id),
        Command::Spawn {
            workspace_id,
            provider,
            name,
        } => spawn(&workspace_id, provider, name),
    }
}

fn parse_args<I>(args: I) -> CliResult<Command>
where
    I: IntoIterator<Item = String>,
{
    let mut args = args.into_iter();
    let first = args.next();

    match first.as_deref() {
        None | Some("help") | Some("--help") | Some("-h") => Ok(Command::Help),
        Some("version") | Some("--version") | Some("-V") => Ok(Command::Version),
        Some(workspace_id) => {
            let workspace_id = workspace_id.trim();
            if workspace_id.is_empty() {
                return Err(ClientError::Protocol("a workspace id is required".into()));
            }

            match args.next().as_deref() {
                Some("ping") => Ok(Command::Ping(workspace_id.to_string())),
                Some("nodes") => Ok(Command::Nodes(workspace_id.to_string())),
                Some("spawn") => {
                    let (provider, name) = parse_spawn_args(&mut args)?;
                    Ok(Command::Spawn {
                        workspace_id: workspace_id.to_string(),
                        provider,
                        name,
                    })
                }
                Some(command) => Err(ClientError::Protocol(format!("unknown command: {command}"))),
                None => Err(ClientError::Protocol(
                    "a command is required after the workspace id".into(),
                )),
            }
        }
    }
}

fn parse_spawn_args<I>(args: &mut I) -> CliResult<(Option<String>, Option<String>)>
where
    I: Iterator<Item = String>,
{
    let mut provider = None;
    let mut name = None;

    while let Some(flag) = args.next() {
        match flag.as_str() {
            "--provider" => provider = Some(require_value(args, "--provider")?),
            "--name" => name = Some(require_value(args, "--name")?),
            other => {
                return Err(ClientError::Protocol(format!(
                    "unknown spawn option: {other}"
                )));
            }
        }
    }

    Ok((provider, name))
}

fn print_help() {
    println!("piettro — control a local Piettro workspace");
    println!();
    println!("Usage: piettro <workspace-id> <command> [options]");
    println!();
    println!("Commands:");
    for brief in COMMANDS {
        println!("  {:<72} {}", brief.usage, brief.description);
    }
    println!();
    println!("Capabilities:");
    println!("{}", capability_brief());
}

fn ping(workspace_id: &str) -> CliResult<()> {
    let mut client = Client::from_env(workspace_id)?;
    print_json(client.ping()?)
}

fn nodes(workspace_id: &str) -> CliResult<()> {
    let mut client = Client::from_env(workspace_id)?;
    print_json(client.request_ok(ControlCommand::ListNodes, serde_json::Value::Null)?)
}

fn spawn(workspace_id: &str, provider: Option<String>, name: Option<String>) -> CliResult<()> {
    let params = serde_json::json!({
        "provider": provider,
        "name": name,
    });
    let mut client = Client::from_env(workspace_id)?;
    print_json(client.request_ok(ControlCommand::CreateTerminal, params)?)
}

fn require_value<I>(args: &mut I, flag: &str) -> CliResult<String>
where
    I: Iterator<Item = String>,
{
    match args.next() {
        Some(value) if !value.trim().is_empty() => Ok(value),
        _ => Err(ClientError::Protocol(format!("{flag} needs a value"))),
    }
}

fn print_json(value: serde_json::Value) -> CliResult<()> {
    let line = serde_json::to_string_pretty(&value)?;
    println!("{line}");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| (*value).to_string()).collect()
    }

    #[test]
    fn parses_ping_with_a_workspace_id() {
        assert_eq!(
            parse_args(args(&["ws-1", "ping"])).unwrap(),
            Command::Ping("ws-1".into())
        );
    }

    #[test]
    fn parses_nodes_with_a_workspace_id() {
        assert_eq!(
            parse_args(args(&["ws-1", "nodes"])).unwrap(),
            Command::Nodes("ws-1".into())
        );
    }

    #[test]
    fn parses_spawn_flags() {
        assert_eq!(
            parse_args(args(&[
                "ws-1",
                "spawn",
                "--provider",
                "opencode",
                "--name",
                "Reviewer",
            ]))
            .unwrap(),
            Command::Spawn {
                workspace_id: "ws-1".into(),
                provider: Some("opencode".into()),
                name: Some("Reviewer".into()),
            }
        );
    }

    #[test]
    fn parses_shell_spawn_without_flags() {
        assert_eq!(
            parse_args(args(&["ws-1", "spawn"])).unwrap(),
            Command::Spawn {
                workspace_id: "ws-1".into(),
                provider: None,
                name: None,
            }
        );
    }

    #[test]
    fn rejects_unknown_commands_and_options() {
        assert!(parse_args(args(&["ws-1", "connect"])).is_err());
        assert!(parse_args(args(&["ws-1", "spawn", "--role", "x"])).is_err());
        assert!(parse_args(args(&[" ", "ping"])).is_err());
    }

    #[test]
    fn parses_help_and_version_without_a_workspace() {
        assert_eq!(parse_args(args(&["help"])).unwrap(), Command::Help);
        assert_eq!(parse_args(args(&["--version"])).unwrap(), Command::Version);
        assert_eq!(parse_args(Vec::new()).unwrap(), Command::Help);
    }
}
