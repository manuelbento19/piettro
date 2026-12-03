use super::*;

struct TestProvider {
    binary: &'static str,
    hint: &'static str,
}

impl AgentProvider for TestProvider {
    fn id(&self) -> &'static str {
        "test"
    }

    fn display_name(&self) -> &'static str {
        "Test"
    }

    fn binary(&self) -> &'static str {
        self.binary
    }

    fn install_hint(&self) -> &'static str {
        self.hint
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            interactive_pty: true,
            structured_messages: false,
            resume: false,
        }
    }
}

#[cfg(unix)]
#[test]
fn detect_marks_an_installed_binary() {
    let info = TestProvider {
        binary: "sh",
        hint: "not used",
    }
    .detect();
    assert!(info.installed);
    assert!(info.install_hint.is_empty());
}

#[test]
fn detect_reports_a_missing_binary_with_guidance() {
    let info = TestProvider {
        binary: "definitely-not-a-real-binary-xyz",
        hint: "install it",
    }
    .detect();
    assert!(!info.installed);
    assert!(info.version.is_none());
    assert_eq!(info.install_hint, "install it");
}
