use crate::agents::ProviderCapabilities;
use crate::agents::providers::AgentProvider;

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
}
