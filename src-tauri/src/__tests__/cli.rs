use super::*;

fn args(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
}

fn parse(values: &[&str]) -> Result<(String, ControlCommand, Value), String> {
    let cli = parse_cli(&args(values)).map_err(|error| error.to_string())?;
    let (command, params) = route(cli.command)?;
    Ok((cli.workspace_id, command, params))
}

#[test]
fn no_arguments_open_the_desktop_app() {
    assert!(!is_cli_invocation(&args(&[])));
}

#[test]
fn gui_launch_noise_is_ignored() {
    assert!(!is_cli_invocation(&args(&["-psn_0_123456"])));
    assert!(!is_cli_invocation(&args(&["-psn_0_123456", "--gui"])));
}

#[test]
fn force_gui_flag_opens_the_desktop_app() {
    assert!(!is_cli_invocation(&args(&["--gui"])));
}

#[test]
fn any_command_is_a_cli_invocation() {
    assert!(is_cli_invocation(&args(&["help"])));
    assert!(is_cli_invocation(&args(&["ws-1", "nodes"])));
}

#[test]
fn note_routes_cover_every_subcommand() {
    let (workspace, list, params) = parse(&["ws-1", "note", "list"]).unwrap();
    assert_eq!(workspace, "ws-1");
    assert_eq!(list, ControlCommand::NoteList);
    assert_eq!(params, json!({}));

    let (_, default_list, params) = parse(&["ws-1", "note"]).unwrap();
    assert_eq!(default_list, ControlCommand::NoteList);
    assert_eq!(params, json!({}));

    let (_, get, params) = parse(&["ws-1", "note", "get", "note-1"]).unwrap();
    assert_eq!(get, ControlCommand::NoteGet);
    assert_eq!(params["id"], "note-1");

    let (_, set, params) = parse(&["ws-1", "note", "set", "note-1", "Ship", "F4"]).unwrap();
    assert_eq!(set, ControlCommand::NoteSet);
    assert_eq!(params["id"], "note-1");
    assert_eq!(params["content"], "Ship F4");

    let (_, create, params) = parse(&[
        "ws-1",
        "note",
        "new",
        "--title",
        "Roadmap",
        "--color",
        "blue",
        "--content",
        "Ship it",
    ])
    .unwrap();
    assert_eq!(create, ControlCommand::NoteCreate);
    assert_eq!(params["title"], "Roadmap");
    assert_eq!(params["color"], "blue");
    assert_eq!(params["content"], "Ship it");

    assert!(parse(&["ws-1", "note", "get"]).is_err());
    assert!(parse(&["ws-1", "note", "set", "note-1"]).is_err());
    assert!(parse(&["ws-1", "note", "set", "note-1", "   "]).is_err());
}

#[test]
fn tell_accepts_wait_as_the_last_argument() {
    let (_, command, params) =
        parse(&["ws-1", "tell", "session-2", "hello", "there", "--wait"]).unwrap();
    assert_eq!(command, ControlCommand::Tell);
    assert_eq!(params["target"], "session-2");
    assert_eq!(params["message"], "hello there");
    assert_eq!(params["wait"], true);
    assert!(parse(&["ws-1", "tell", "session-2"]).is_err());
}

#[test]
fn reply_requires_an_id_and_a_body() {
    assert!(parse(&["ws-1", "reply", "msg-1"]).is_err());
    assert!(parse(&["ws-1", "reply", "msg-1", "   "]).is_err());
    let (_, command, params) = parse(&["ws-1", "reply", "msg-1", "hi", "back"]).unwrap();
    assert_eq!(command, ControlCommand::Reply);
    assert_eq!(params["id"], "msg-1");
    assert_eq!(params["message"], "hi back");
}

#[test]
fn spawn_accepts_provider_and_name() {
    let (_, command, params) = parse(&[
        "ws-1",
        "spawn",
        "--provider",
        "opencode",
        "--name",
        "Reviewer",
    ])
    .unwrap();
    assert_eq!(command, ControlCommand::CreateTerminal);
    assert_eq!(params["provider"], "opencode");
    assert_eq!(params["name"], "Reviewer");
}

#[test]
fn unknown_commands_are_rejected() {
    assert!(parse(&["ws-1", "unknown"]).is_err());
    assert!(parse(&["ws-1"]).is_err());
}
