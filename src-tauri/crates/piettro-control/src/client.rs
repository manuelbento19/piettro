use std::io::{BufRead, BufReader, Write};

use serde_json::Value;
use thiserror::Error;

use crate::endpoint::{Endpoint, EndpointError};
use crate::protocol::{ControlCommand, ControlRequest, ControlResponse, ENV_ENDPOINT, ENV_TOKEN};
use crate::transport;

#[derive(Debug, Error)]
pub enum ClientError {
    #[error("missing environment variable {name}")]
    MissingEnv { name: &'static str },
    #[error(transparent)]
    Endpoint(#[from] EndpointError),
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error("invalid control response: {0}")]
    Protocol(String),
    #[error("{code}: {message}")]
    Remote { code: String, message: String },
}

pub struct Client {
    reader: BufReader<interprocess::local_socket::prelude::LocalSocketStream>,
    token: String,
    workspace_id: String,
    next_id: u64,
}

impl Client {
    pub fn connect(
        endpoint: &Endpoint,
        token: impl Into<String>,
        workspace_id: impl Into<String>,
    ) -> Result<Self, ClientError> {
        let stream = transport::connect(endpoint)?;
        Ok(Self {
            reader: BufReader::new(stream),
            token: token.into(),
            workspace_id: workspace_id.into(),
            next_id: 1,
        })
    }

    pub fn from_env(workspace_id: impl Into<String>) -> Result<Self, ClientError> {
        let endpoint: Endpoint = std::env::var(ENV_ENDPOINT)
            .map_err(|_| ClientError::MissingEnv { name: ENV_ENDPOINT })?
            .parse()?;
        let token =
            std::env::var(ENV_TOKEN).map_err(|_| ClientError::MissingEnv { name: ENV_TOKEN })?;
        Self::connect(&endpoint, token, workspace_id)
    }

    pub fn request(
        &mut self,
        command: ControlCommand,
        params: Value,
    ) -> Result<ControlResponse, ClientError> {
        let id = format!("cli-{}", self.next_id);
        self.next_id += 1;

        let request = ControlRequest {
            token: self.token.clone(),
            id: id.clone(),
            workspace_id: self.workspace_id.clone(),
            command,
            params,
        };
        let mut line = serde_json::to_string(&request)?;
        line.push('\n');

        self.reader.get_mut().write_all(line.as_bytes())?;
        self.reader.get_mut().flush()?;

        let mut response_line = String::new();
        if self.reader.read_line(&mut response_line)? == 0 {
            return Err(ClientError::Protocol(
                "control server closed the connection".into(),
            ));
        }

        let response: ControlResponse = serde_json::from_str(&response_line)?;
        if response.id != id {
            return Err(ClientError::Protocol(format!(
                "expected response id {id}, got {}",
                response.id
            )));
        }

        Ok(response)
    }

    pub fn request_ok(
        &mut self,
        command: ControlCommand,
        params: Value,
    ) -> Result<Value, ClientError> {
        let response = self.request(command, params)?;
        if response.ok {
            return Ok(response.result.unwrap_or(Value::Null));
        }

        let error = response
            .error
            .unwrap_or_else(|| crate::protocol::ControlError {
                code: "internal".into(),
                message: "control server returned an error without details".into(),
            });
        Err(ClientError::Remote {
            code: error.code,
            message: error.message,
        })
    }

    pub fn ping(&mut self) -> Result<Value, ClientError> {
        self.request_ok(ControlCommand::Ping, Value::Null)
    }
}

#[cfg(test)]
mod tests {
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
}
