use std::env;
use std::error::Error;
use std::process::ExitCode;

use piettro_control::Client;
use piettro_control::protocol::{ControlCommand, ENV_CLI, capability_brief};
use serde_json::Value;

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("piettro: {error}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    match args.next().as_deref() {
        None | Some("help") | Some("--help") | Some("-h") => {
            print_help();
            Ok(())
        }
        Some("version") | Some("--version") | Some("-V") => {
            println!("piettro {}", env!("CARGO_PKG_VERSION"));
            Ok(())
        }
        Some("capabilities") => {
            if let Ok(path) = env::var(ENV_CLI) {
                eprintln!("cli: {path}");
            }
            println!("{}", capability_brief());
            Ok(())
        }
        Some("ping") => ping(),
        Some("nodes") => nodes(),
        Some("spawn") => spawn(args),
        Some(command) => Err(format!("unknown command: {command}").into()),
    }
}

fn ping() -> Result<(), Box<dyn Error>> {
    let mut client = Client::from_env()?;
    let result = client.ping()?;
    println!("{}", serde_json::to_string(&result)?);
    Ok(())
}

fn nodes() -> Result<(), Box<dyn Error>> {
    let mut client = Client::from_env()?;
    let result = client.request_ok(ControlCommand::ListNodes, Value::Null)?;
    println!("{}", serde_json::to_string_pretty(&result)?);
    Ok(())
}

fn spawn(mut args: impl Iterator<Item = String>) -> Result<(), Box<dyn Error>> {
    let mut params = serde_json::Map::new();

    while let Some(argument) = args.next() {
        let key = match argument.as_str() {
            "--provider" => "provider",
            "--name" => "name",
            "--role-name" => "roleName",
            "--role-text" => "roleText",
            "--model" => "model",
            "--agent" => "agent",
            "--icon" => "icon",
            "--accent" => "accent",
            _ => return Err(format!("unknown spawn option: {argument}").into()),
        };
        let value = args
            .next()
            .ok_or_else(|| format!("missing value for {argument}"))?;
        params.insert(key.into(), Value::String(value));
    }

    let mut client = Client::from_env()?;
    let result = client.request_ok(ControlCommand::CreateTerminal, Value::Object(params))?;
    println!("{}", serde_json::to_string_pretty(&result)?);
    Ok(())
}

fn print_help() {
    println!("{}", capability_brief());
}
