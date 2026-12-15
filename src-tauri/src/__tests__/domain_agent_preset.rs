use super::*;

#[test]
fn trims_a_name() {
    assert_eq!(validate_name("  Default  ").unwrap(), "Default");
}

#[test]
fn rejects_an_empty_name() {
    assert_eq!(validate_name("   ").unwrap_err().code(), "invalid_input");
}

#[test]
fn only_accepts_known_providers() {
    assert_eq!(validate_provider("opencode").unwrap(), "opencode");
    assert_eq!(validate_provider("copilot").unwrap(), "copilot");
    assert_eq!(
        validate_provider("not-a-provider").unwrap_err().code(),
        "invalid_input"
    );
}

#[test]
fn normalizes_blank_config_values_to_none() {
    let config = validate_config(&AgentLaunchConfig {
        model: Some("   ".into()),
        agent: None,
    })
    .unwrap();
    assert!(config.model.is_none());
}

#[test]
fn rejects_unsafe_config_values() {
    for value in ["--auto", "a b", "a\nb"] {
        let config = AgentLaunchConfig {
            model: Some(value.into()),
            agent: None,
        };
        assert_eq!(
            validate_config(&config).unwrap_err().code(),
            "invalid_input",
            "{value:?} should be rejected"
        );
    }
}
