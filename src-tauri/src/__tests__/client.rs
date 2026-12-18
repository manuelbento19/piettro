use std::thread;

use interprocess::local_socket::traits::Listener;
use serde_json::json;

use super::*;
use crate::protocol::ControlResponse;
use crate::transport;

#[test]
fn client_rejects_remote_errors() {
    let endpoint = crate::transport::test_endpoint();
    let listener = transport::bind(&endpoint).unwrap();
    let server_endpoint = endpoint.clone();

    let server = thread::spawn(move || {
        let stream = listener.accept().unwrap();
        let mut reader = BufReader::new(stream);
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let response =
            ControlResponse::error("cli-1".into(), "invalid_input", "target is required");
        let mut payload = serde_json::to_string(&response).unwrap();
        payload.push('\n');
        reader.get_mut().write_all(payload.as_bytes()).unwrap();
        reader.get_mut().flush().unwrap();
    });

    let mut client = Client::connect(&server_endpoint, "token", "ws-1").unwrap();
    let error = client.ping().unwrap_err();
    assert!(matches!(error, ClientError::Remote { ref code, .. } if code == "invalid_input"));

    server.join().unwrap();
    transport::remove_endpoint(&endpoint);
}

#[test]
fn client_sends_token_workspace_and_request_id() {
    let endpoint = crate::transport::test_endpoint();
    let listener = transport::bind(&endpoint).unwrap();
    let server_endpoint = endpoint.clone();

    let server = thread::spawn(move || {
        let stream = listener.accept().unwrap();
        let mut reader = BufReader::new(stream);
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let request: ControlRequest = serde_json::from_str(&line).unwrap();
        assert_eq!(request.token, "secret");
        assert_eq!(request.id, "cli-1");
        assert_eq!(request.workspace_id, "ws-1");
        assert_eq!(request.command, ControlCommand::Ping);
        assert_eq!(request.params, json!(null));

        let response = ControlResponse::ok("cli-1".into(), json!({ "pong": true }));
        let mut payload = serde_json::to_string(&response).unwrap();
        payload.push('\n');
        reader.get_mut().write_all(payload.as_bytes()).unwrap();
        reader.get_mut().flush().unwrap();
    });

    let mut client = Client::connect(&server_endpoint, "secret", "ws-1").unwrap();
    let result = client.ping().unwrap();
    assert_eq!(result, json!({ "pong": true }));

    server.join().unwrap();
    transport::remove_endpoint(&endpoint);
}
