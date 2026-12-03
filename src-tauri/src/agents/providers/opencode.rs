use crate::agents::ProviderCapabilities;
use crate::agents::providers::AgentProvider;
use crate::domain::agent_preset::AgentLaunchConfig;
use crate::errors::AppResult;

pub struct OpenCodeProvider;

impl AgentProvider for OpenCodeProvider {
    fn id(&self) -> &'static str {
        "opencode"
    }

    fn display_name(&self) -> &'static str {
        "OpenCode"
    }

    fn binary(&self) -> &'static str {
        "opencode"
    }

    fn install_hint(&self) -> &'static str {
        "Install OpenCode from https://opencode.ai and ensure `opencode` is on your PATH."
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            interactive_pty: true,
            structured_messages: false,
            resume: false,
        }
    }

    fn launch_args_for(&self, config: &AgentLaunchConfig) -> AppResult<Vec<String>> {
        let mut args = self.launch_args();
        if let Some(model) = &config.model {
            args.push("--model".to_string());
            args.push(model.clone());
        }
        if let Some(agent) = &config.agent {
            args.push("--agent".to_string());
            args.push(agent.clone());
        }
        Ok(args)
    }
}

#[cfg(test)]
#[path = "../../__tests__/agents_providers_opencode.rs"]
mod tests;
