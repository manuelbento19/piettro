use super::*;

#[test]
fn registry_lists_every_agent_with_a_unique_id() {
    let ids: Vec<&str> = all().iter().map(|provider| provider.id()).collect();
    for expected in ["opencode", "claude", "antigravity", "codex", "copilot"] {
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
