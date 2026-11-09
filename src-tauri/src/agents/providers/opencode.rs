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
mod tests {
    use super::*;

    #[test]
    fn reports_its_descriptor_verbatim() {
        let provider = OpenCodeProvider;
        assert_eq!(provider.id(), "opencode");
        assert_eq!(provider.display_name(), "OpenCode");
        assert_eq!(provider.binary(), "opencode");
        assert!(provider.capabilities().interactive_pty);
    }

    #[test]
    fn maps_the_launch_config_to_cli_args() {
        let provider = OpenCodeProvider;
        assert!(
            provider
                .launch_args_for(&AgentLaunchConfig::default())
                .unwrap()
                .is_empty()
        );
        assert_eq!(
            provider
                .launch_args_for(&AgentLaunchConfig {
                    model: Some("gpt-5".into()),
                    agent: Some("build".into()),
                })
                .unwrap(),
            vec!["--model", "gpt-5", "--agent", "build"]
        );
    }
}
