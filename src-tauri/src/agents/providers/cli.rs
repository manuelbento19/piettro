//! A generic CLI coding agent launched interactively in a PTY.

use crate::agents::ProviderCapabilities;
use crate::agents::providers::AgentProvider;

#[derive(Debug)]
pub struct CliProvider {
    id: &'static str,
    display_name: &'static str,
    binary: &'static str,
    install_hint: &'static str,
}

impl CliProvider {
    pub const fn new(
        id: &'static str,
        display_name: &'static str,
        binary: &'static str,
        install_hint: &'static str,
    ) -> Self {
        Self {
            id,
            display_name,
            binary,
            install_hint,
        }
    }
}

impl AgentProvider for CliProvider {
    fn id(&self) -> &'static str {
        self.id
    }

    fn display_name(&self) -> &'static str {
        self.display_name
    }

    fn binary(&self) -> &'static str {
        self.binary
    }

    fn install_hint(&self) -> &'static str {
        self.install_hint
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            interactive_pty: true,
            structured_messages: false,
            resume: false,
        }
    }
}

#[cfg(test)]
#[path = "../../__tests__/agents_providers_cli.rs"]
mod tests;
