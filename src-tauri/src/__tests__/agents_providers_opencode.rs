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
