use std::fmt;
use std::path::PathBuf;
use std::str::FromStr;

use thiserror::Error;

/// A platform-specific local control endpoint.
///
/// The value is stored as an opaque environment string:
///
/// - `unix:/path/to/control.sock`
/// - `pipe:\\.\pipe\piettro-...`
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Endpoint {
    Unix(PathBuf),
    Pipe(String),
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum EndpointError {
    #[error("control endpoint is empty")]
    Empty,
    #[error("unsupported control endpoint scheme")]
    UnsupportedScheme,
    #[error("control endpoint has no address")]
    MissingAddress,
}

impl Endpoint {
    pub fn unix(path: impl Into<PathBuf>) -> Self {
        Self::Unix(path.into())
    }

    pub fn pipe(name: impl Into<String>) -> Self {
        Self::Pipe(name.into())
    }

    pub fn address(&self) -> String {
        match self {
            Self::Unix(path) => path.to_string_lossy().into_owned(),
            Self::Pipe(path) => path.clone(),
        }
    }
}

impl fmt::Display for Endpoint {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Unix(path) => write!(formatter, "unix:{}", path.display()),
            Self::Pipe(path) => write!(formatter, "pipe:{path}"),
        }
    }
}

impl FromStr for Endpoint {
    type Err = EndpointError;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        let value = value.trim();
        if value.is_empty() {
            return Err(EndpointError::Empty);
        }

        if let Some(address) = value.strip_prefix("unix:") {
            if address.is_empty() {
                return Err(EndpointError::MissingAddress);
            }
            return Ok(Self::Unix(PathBuf::from(address)));
        }

        if let Some(address) = value.strip_prefix("pipe:") {
            if address.is_empty() {
                return Err(EndpointError::MissingAddress);
            }
            return Ok(Self::Pipe(address.to_string()));
        }

        Err(EndpointError::UnsupportedScheme)
    }
}

#[cfg(test)]
#[path = "../../../src/__tests__/endpoint.rs"]
mod tests;
