mod events;
mod launch;
mod manager;
#[cfg(unix)]
mod process_tree;
mod role;
mod session;

pub use events::TerminalEvent;
pub use manager::TerminalManager;
pub use role::RoleSpec;
pub(crate) use role::prepare as prepare_role;

use serde::{Deserialize, Serialize};

use crate::errors::{AppError, AppResult};

/// The kind of program a session runs. This is a closed set: the frontend can
/// never request an arbitrary executable.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionKind {
    Shell,
    Agent,
}

impl SessionKind {
    pub fn as_str(self) -> &'static str {
        match self {
            SessionKind::Shell => "shell",
            SessionKind::Agent => "agent",
        }
    }
}

/// Input for `terminal_start`.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalSpec {
    pub kind: SessionKind,
    #[serde(default)]
    pub provider: Option<String>,
    #[serde(default)]
    pub config: Option<crate::domain::agent_preset::AgentLaunchConfig>,
    /// Optional role injected when an agent starts. Ignored for shell sessions.
    #[serde(default)]
    pub role: Option<RoleSpec>,
    #[serde(default)]
    pub cwd: Option<String>,
    #[serde(default)]
    pub node_id: Option<String>,
    #[serde(default)]
    pub workspace_id: Option<String>,
    #[serde(default = "default_cols")]
    pub cols: u16,
    #[serde(default = "default_rows")]
    pub rows: u16,
}

fn default_cols() -> u16 {
    80
}

fn default_rows() -> u16 {
    24
}

impl TerminalSpec {
    /// Validate and normalize untrusted frontend input.
    pub fn validated(&self) -> AppResult<(std::path::PathBuf, u16, u16)> {
        let Some(path) = self.cwd.as_deref().filter(|path| !path.is_empty()) else {
            return Err(AppError::InvalidInput(
                "working directory is required".to_string(),
            ));
        };
        let cwd = std::path::PathBuf::from(path);

        let is_dir = std::fs::metadata(&cwd)
            .map(|meta| meta.is_dir())
            .unwrap_or(false);
        if !is_dir {
            return Err(AppError::InvalidInput(format!(
                "working directory does not exist or is not a directory: {}",
                cwd.display()
            )));
        }

        Ok((cwd, self.cols.clamp(1, 1000), self.rows.clamp(1, 1000)))
    }
}

/// Serializable description of a live session.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionInfo {
    pub id: String,
    pub kind: String,
    pub program: String,
    pub cwd: String,
    pub cols: u16,
    pub rows: u16,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub node_id: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_id: Option<String>,
}
