use super::*;

fn args(values: &[&str]) -> Vec<String> {
    values.iter().map(|value| value.to_string()).collect()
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
    let (command, params) = route_tell(&args(&["session-2", "hello", "there", "--wait"])).unwrap();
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
