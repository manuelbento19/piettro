use std::io::{BufRead, BufReader, Write};

use serde_json::Value;
use thiserror::Error;

use crate::endpoint::{Endpoint, EndpointError};
use crate::protocol::{ControlCommand, ControlRequest, ControlResponse};
use crate::transport;

#[derive(Debug, Error)]
pub enum ClientError {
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
#[path = "../../../src/__tests__/client.rs"]
mod tests;
