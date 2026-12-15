use super::*;

#[test]
fn reports_its_descriptor_verbatim() {
    let provider = CopilotProvider;
    assert_eq!(provider.id(), "copilot");
    assert_eq!(provider.display_name(), "Muse");
    assert_eq!(provider.binary(), "copilot");
    assert!(provider.capabilities().interactive_pty);
}

#[test]
fn maps_the_launch_config_to_cli_args() {
    let provider = CopilotProvider;
    assert!(
        provider
            .launch_args_for(&AgentLaunchConfig::default())
            .unwrap()
            .is_empty()
    );
    assert_eq!(
        provider
            .launch_args_for(&AgentLaunchConfig {
                model: Some("gpt-5.6-sol".into()),
                agent: Some("reviewer".into()),
            })
            .unwrap(),
        vec!["--model", "gpt-5.6-sol", "--agent", "reviewer"]
    );
}
