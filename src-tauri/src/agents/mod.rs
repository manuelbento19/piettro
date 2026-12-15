use serde::Serialize;

use providers::cli::CliProvider;

pub mod known_paths;
pub mod providers;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCapabilities {
    pub interactive_pty: bool,
    pub structured_messages: bool,
    pub resume: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
    pub id: String,
    pub display_name: String,
    pub command: String,
    pub installed: bool,
    pub version: Option<String>,
    pub install_hint: String,
    pub capabilities: ProviderCapabilities,
}

const CLAUDE: CliProvider = CliProvider::new(
    "claude",
    "Claude Code",
    "claude",
    "Install Claude Code from https://claude.com/claude-code and ensure `claude` is on your PATH.",
);

const ANTIGRAVITY: CliProvider = CliProvider::new(
    "antigravity",
    "Antigravity",
    "agy",
    "Install Antigravity and ensure `agy` is on your PATH.",
);

const CODEX: CliProvider = CliProvider::new(
    "codex",
    "Codex",
    "codex",
    "Install Codex from https://developers.openai.com/codex and ensure `codex` is on your PATH.",
);

/// Closed allowlist of every supported provider.
pub fn all() -> Vec<Box<dyn providers::AgentProvider>> {
    vec![
        Box::new(providers::opencode::OpenCodeProvider),
        Box::new(CLAUDE),
        Box::new(ANTIGRAVITY),
        Box::new(CODEX),
        Box::new(providers::copilot::CopilotProvider),
    ]
}

/// Detect every known provider.
pub fn detect_all() -> Vec<ProviderInfo> {
    all().iter().map(|provider| provider.detect()).collect()
}

pub fn provider(id: &str) -> Option<Box<dyn providers::AgentProvider>> {
    all().into_iter().find(|provider| provider.id() == id)
}

#[cfg(test)]
#[path = "../__tests__/agents_mod.rs"]
mod tests;
