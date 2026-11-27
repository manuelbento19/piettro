use std::env;
use std::process::ExitCode;

use piettro_control::protocol::{COMMANDS, ENV_SESSION};
use piettro_control::{Client, ControlCommand, Endpoint};
use serde_json::{Value, json};

fn main() -> ExitCode {
    match run() {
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

fn run() -> Result<Option<Value>, String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let first = match args.first() {
        Some(arg) => arg.as_str(),
        None => {
            print_help();
            return Ok(None);
        }
    };

    if matches!(first, "help" | "--help" | "-h") {
        print_help();
        return Ok(None);
    }
    if matches!(first, "version" | "--version" | "-V") {
        println!("piettro {}", env!("CARGO_PKG_VERSION"));
        return Ok(None);
    }

    let workspace = first.to_string();
    let command = match args.get(1) {
        Some(command) => command.as_str(),
        None => {
            print_help();
            return Ok(None);
        }
    };
    if matches!(command, "help" | "--help" | "-h") {
        print_help();
        return Ok(None);
    }
    let rest = &args[2..];
    let endpoint = env::var("PIETTRO_CONTROL_ENDPOINT")
        .map_err(|_| "PIETTRO_CONTROL_ENDPOINT is not set".to_string())?;
    let token = env::var("PIETTRO_CONTROL_TOKEN")
        .map_err(|_| "PIETTRO_CONTROL_TOKEN is not set".to_string())?;
    let endpoint: Endpoint = endpoint
        .parse::<Endpoint>()
        .map_err(|error| error.to_string())?;
    let mut client =
        Client::connect(&endpoint, token, &workspace).map_err(|error| error.to_string())?;

    let (control, params) = match command {
        "ping" => (ControlCommand::Ping, json!({})),
        "terminals" => (ControlCommand::ListTerminals, json!({})),
        "nodes" => (ControlCommand::ListNodes, json!({})),
        "spawn" => route_spawn(rest)?,
        "edges" => (ControlCommand::ListEdges, json!({})),
        "connect" => {
            let source = rest
                .first()
                .ok_or_else(|| usage("connect <source> <target>"))?;
            let target = rest
                .get(1)
                .ok_or_else(|| usage("connect <source> <target>"))?;
            (
                ControlCommand::CreateEdge,
                json!({ "source": source, "target": target }),
            )
        }
        "disconnect" => {
            let id = rest.first().ok_or_else(|| usage("disconnect <edge-id>"))?;
            (ControlCommand::DeleteEdge, json!({ "id": id }))
        }
        "note" => route_note(rest)?,
        "tell" => route_tell(rest)?,
        "inbox" => (
            ControlCommand::Inbox,
            json!({ "session": env::var(ENV_SESSION).ok() }),
        ),
        "reply" => route_reply(rest)?,
        "help" | "--help" | "-h" => {
            print_help();
            return Ok(None);
        }
        other => return Err(format!("unknown command: {other}")),
    };

    let response = client
        .request(control, params)
        .map_err(|error| error.to_string())?;
    if response.ok {
        Ok(Some(response.result.unwrap_or(Value::Null)))
    } else {
        let error = response.error.unwrap_or(piettro_control::ControlError {
            code: "internal".to_string(),
            message: "unknown error".to_string(),
        });
        Err(format!("{}: {}", error.code, error.message))
    }
}

fn route_spawn(args: &[String]) -> Result<(ControlCommand, Value), String> {
    let mut provider = None;
    let mut name = None;
    let mut index = 0;
    while index < args.len() {
        match args[index].as_str() {
            "--provider" => {
                provider = Some(
                    args.get(index + 1)
                        .ok_or_else(|| usage("spawn --provider <name>"))?
                        .clone(),
                );
                index += 2;
            }
            "--name" => {
                name = Some(
                    args.get(index + 1)
                        .ok_or_else(|| usage("spawn --name <title>"))?
                        .clone(),
                );
                index += 2;
            }
            other => return Err(format!("unknown spawn option: {other}")),
        }
    }
    Ok((
        ControlCommand::CreateTerminal,
        json!({ "provider": provider, "name": name }),
    ))
}

fn route_note(args: &[String]) -> Result<(ControlCommand, Value), String> {
    let subcommand = args.first().map(String::as_str).unwrap_or("list");
    match subcommand {
        "list" => Ok((ControlCommand::NoteList, json!({}))),
        "get" => {
            let id = args.get(1).ok_or_else(|| usage("note get <id>"))?;
            Ok((ControlCommand::NoteGet, json!({ "id": id })))
        }
        "set" => {
            let id = args
                .get(1)
                .ok_or_else(|| usage("note set <id> <content>"))?;
            let content = args[2..].join(" ").trim().to_string();
            if content.is_empty() {
                return Err(usage("note set <id> <content>"));
            }
            Ok((
                ControlCommand::NoteSet,
                json!({ "id": id, "content": content }),
            ))
        }
        "new" => {
            let mut title = None;
            let mut color = None;
            let mut content = None;
            let mut index = 1;
            while index < args.len() {
                match args[index].as_str() {
                    "--title" => {
                        title = Some(
                            args.get(index + 1)
                                .ok_or_else(|| usage("note new --title <title>"))?
                                .clone(),
                        );
                        index += 2;
                    }
                    "--color" => {
                        color = Some(
                            args.get(index + 1)
                                .ok_or_else(|| usage("note new --color <color>"))?
                                .clone(),
                        );
                        index += 2;
                    }
                    "--content" => {
                        content = Some(
                            args.get(index + 1)
                                .ok_or_else(|| usage("note new --content <content>"))?
                                .clone(),
                        );
                        index += 2;
                    }
                    other => return Err(format!("unknown note new option: {other}")),
                }
            }
            Ok((
                ControlCommand::NoteCreate,
                json!({ "title": title, "color": color, "content": content }),
            ))
        }
        other => Err(format!("unknown note subcommand: {other}")),
    }
}

fn route_tell(args: &[String]) -> Result<(ControlCommand, Value), String> {
    let mut wait = false;
    let mut words = args.to_vec();
    if words.last().map(String::as_str) == Some("--wait") {
        wait = true;
        words.pop();
    }
    let target = words
        .first()
        .ok_or_else(|| usage("tell <id> <message> [--wait]"))?;
    let message = words[1..].join(" ").trim().to_string();
    if message.is_empty() {
        return Err(usage("tell <id> <message> [--wait]"));
    }
    Ok((
        ControlCommand::Tell,
        json!({
            "target": target,
            "message": message,
            "from": env::var(ENV_SESSION).ok(),
            "wait": wait,
        }),
    ))
}

fn route_reply(args: &[String]) -> Result<(ControlCommand, Value), String> {
    let id = args
        .first()
        .ok_or_else(|| usage("reply <message-id> <message>"))?;
    let message = args[1..].join(" ").trim().to_string();
    if message.is_empty() {
        return Err(usage("reply <message-id> <message>"));
    }
    Ok((
        ControlCommand::Reply,
        json!({
            "id": id,
            "message": message,
            "from": env::var(ENV_SESSION).ok(),
        }),
    ))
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
mod tests {
    use super::*;

    fn args(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| value.to_string()).collect()
    }

    #[test]
    fn note_routes_cover_every_subcommand() {
        let (list, params) = route_note(&args(&["list"])).unwrap();
        assert_eq!(list, ControlCommand::NoteList);
        assert_eq!(params, json!({}));

        let (get, params) = route_note(&args(&["get", "note-1"])).unwrap();
        assert_eq!(get, ControlCommand::NoteGet);
        assert_eq!(params["id"], "note-1");

        let (set, params) = route_note(&args(&["set", "note-1", "Ship", "F4"])).unwrap();
        assert_eq!(set, ControlCommand::NoteSet);
        assert_eq!(params["content"], "Ship F4");

        let (create, params) = route_note(&args(&["new", "--title", "Roadmap"])).unwrap();
        assert_eq!(create, ControlCommand::NoteCreate);
        assert_eq!(params["title"], "Roadmap");
    }

    #[test]
    fn tell_accepts_wait_as_the_last_argument() {
        let (command, params) =
            route_tell(&args(&["session-2", "hello", "there", "--wait"])).unwrap();
        assert_eq!(command, ControlCommand::Tell);
        assert_eq!(params["target"], "session-2");
        assert_eq!(params["message"], "hello there");
        assert_eq!(params["wait"], true);
    }

    #[test]
    fn reply_requires_an_id_and_a_body() {
        assert!(route_reply(&args(&["msg-1"])).is_err());
        let (command, params) = route_reply(&args(&["msg-1", "hi", "back"])).unwrap();
        assert_eq!(command, ControlCommand::Reply);
        assert_eq!(params["id"], "msg-1");
        assert_eq!(params["message"], "hi back");
    }

    #[test]
    fn spawn_accepts_provider_and_name() {
        let (command, params) =
            route_spawn(&args(&["--provider", "opencode", "--name", "Reviewer"])).unwrap();
        assert_eq!(command, ControlCommand::CreateTerminal);
        assert_eq!(params["provider"], "opencode");
        assert_eq!(params["name"], "Reviewer");
    }
}
