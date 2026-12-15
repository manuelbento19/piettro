use crate::agents::ProviderCapabilities;
use crate::agents::providers::AgentProvider;
use crate::domain::agent_preset::AgentLaunchConfig;
use crate::errors::AppResult;

pub struct CopilotProvider;

impl AgentProvider for CopilotProvider {
    fn id(&self) -> &'static str {
        "copilot"
    }

    fn display_name(&self) -> &'static str {
        "Muse"
    }

    fn binary(&self) -> &'static str {
        "copilot"
    }

    fn install_hint(&self) -> &'static str {
        "Install the Muse CLI from https://github.com/github/copilot-cli and ensure `copilot` is on your PATH."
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
#[path = "../../__tests__/agents_providers_copilot.rs"]
mod tests;
