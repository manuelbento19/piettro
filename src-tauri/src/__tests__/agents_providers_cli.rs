use super::*;

#[test]
fn reports_its_descriptor_verbatim() {
    let provider = CliProvider::new("codex", "Codex", "codex", "install codex");
    assert_eq!(provider.id(), "codex");
    assert_eq!(provider.display_name(), "Codex");
    assert_eq!(provider.binary(), "codex");
    assert_eq!(provider.install_hint(), "install codex");
    assert!(provider.capabilities().interactive_pty);
}
