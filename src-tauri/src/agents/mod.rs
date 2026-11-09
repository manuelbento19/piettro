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
mod tests {
    use super::*;

    #[test]
    fn registry_lists_every_agent_with_a_unique_id() {
        let ids: Vec<&str> = all().iter().map(|provider| provider.id()).collect();
        for expected in ["opencode", "claude", "antigravity", "codex"] {
            assert!(ids.contains(&expected), "{expected} should be registered");
        }
        let mut unique = ids.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(unique.len(), ids.len(), "provider ids must be unique");
    }

    #[test]
    fn every_provider_describes_itself_completely() {
        for provider in all() {
            assert!(!provider.id().is_empty(), "id must not be empty");
            assert!(!provider.display_name().is_empty(), "display name");
            assert!(!provider.binary().is_empty(), "binary");
            assert!(!provider.install_hint().is_empty(), "install hint");
            assert!(
                provider.capabilities().interactive_pty,
                "{} should be PTY-driven",
                provider.id()
            );
        }
    }
}
