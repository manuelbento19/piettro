//! Provider descriptors. Providers only describe themselves; spawning is handled
//! by the terminal manager.

use std::path::{Path, PathBuf};

use crate::agents::{ProviderCapabilities, ProviderInfo};
use crate::domain::agent_preset::AgentLaunchConfig;
use crate::errors::{AppError, AppResult};

pub mod cli;
pub mod copilot;
pub mod opencode;

/// A supported coding-agent CLI.
pub trait AgentProvider: Send + Sync {
    fn id(&self) -> &'static str;
    fn display_name(&self) -> &'static str;
    fn binary(&self) -> &'static str;
    fn install_hint(&self) -> &'static str;
    fn capabilities(&self) -> ProviderCapabilities;

    fn launch_args(&self) -> Vec<String> {
        Vec::new()
    }

    /// `config` is expected to be normalized by
    /// [`crate::domain::agent_preset::validate_config`].
    fn launch_args_for(&self, config: &AgentLaunchConfig) -> AppResult<Vec<String>> {
        let _ = config;
        Ok(self.launch_args())
    }

    /// Resolve the executable, including directories a GUI app does not inherit.
    fn resolve_program(&self) -> AppResult<PathBuf> {
        crate::agents::known_paths::resolve(self.binary())
            .ok_or_else(|| AppError::ProviderNotInstalled(self.id().to_string()))
    }

    /// Availability and version. Never launches a session.
    fn detect(&self) -> ProviderInfo {
        match self.resolve_program() {
            Ok(path) => ProviderInfo {
                id: self.id().to_string(),
                display_name: self.display_name().to_string(),
                command: self.binary().to_string(),
                installed: true,
                version: version_of(&path),
                install_hint: String::new(),
                capabilities: self.capabilities(),
            },
            Err(_) => ProviderInfo {
                id: self.id().to_string(),
                display_name: self.display_name().to_string(),
                command: self.binary().to_string(),
                installed: false,
                version: None,
                install_hint: self.install_hint().to_string(),
                capabilities: self.capabilities(),
            },
        }
    }
}

fn version_of(path: &Path) -> Option<String> {
    let output = std::process::Command::new(path)
        .arg("--version")
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines()
        .next()
        .map(|line| line.trim().to_string())
        .filter(|line| !line.is_empty())
}

#[cfg(test)]
#[path = "../../__tests__/agents_providers_mod.rs"]
mod tests;
