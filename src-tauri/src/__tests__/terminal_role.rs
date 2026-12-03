use super::*;

fn role(name: &str, instructions: &str) -> RoleSpec {
    RoleSpec {
        name: name.to_string(),
        instructions: instructions.to_string(),
    }
}

#[test]
fn slug_keeps_letters_digits_and_dashes() {
    assert_eq!(slug("Reviewer"), "reviewer");
    assert_eq!(slug("Lead Engineer"), "lead-engineer");
    assert_eq!(slug("QA / Tester"), "qa-tester");
}

#[test]
fn slug_cannot_escape_the_role_root() {
    assert_eq!(slug("../../etc/passwd"), "etc-passwd");
    assert_eq!(slug(".."), "default");
    assert_eq!(slug("/"), "default");
    assert!(!slug("../../evil").contains('/'));
    assert!(!slug("../../evil").contains(".."));
}

#[test]
fn slug_falls_back_to_default_when_empty() {
    assert_eq!(slug(""), "default");
    assert_eq!(slug("   "), "default");
    assert_eq!(slug("!!!"), "default");
}

#[test]
fn validate_rejects_empty_instructions() {
    assert_eq!(
        validate(&role("Reviewer", "   ")).unwrap_err().code(),
        "invalid_input"
    );
}

#[test]
fn validate_rejects_oversized_fields() {
    let long_name = "n".repeat(MAX_NAME + 1);
    assert_eq!(
        validate(&role(&long_name, "ok")).unwrap_err().code(),
        "invalid_input"
    );
    let long_instructions = "x".repeat(MAX_INSTRUCTIONS + 1);
    assert_eq!(
        validate(&role("Reviewer", &long_instructions))
            .unwrap_err()
            .code(),
        "invalid_input"
    );
}

#[test]
fn prepare_writes_the_files_inside_the_workspace() {
    let workspace = std::env::temp_dir().join(format!("piettro-role-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&workspace).unwrap();

    let dir = prepare(
        &workspace,
        Some(&role("Reviewer", "Review every diff.")),
        Some("ws-1"),
    )
    .expect("role should be prepared");

    assert!(
        dir.starts_with(&workspace),
        "role dir must stay in-workspace"
    );
    assert_eq!(
        dir,
        workspace.join(ROLE_ROOT).join("agents").join("reviewer")
    );

    let agents = std::fs::read_to_string(dir.join("AGENTS.md")).unwrap();
    assert!(agents.contains("# Role: Reviewer"));
    assert!(agents.contains("Review every diff."));
    assert!(agents.contains(&capability_brief()));
    assert!(agents.contains(&format!("Workspace root: {}", workspace.display())));
    assert!(agents.contains("Workspace id: ws-1"));
    assert!(agents.contains("Always pass this id to the CLI, for example: piettro \"ws-1\" nodes"));

    let claude = std::fs::read_to_string(dir.join("CLAUDE.md")).unwrap();
    assert_eq!(claude, agents, "claude mirrors the AGENTS.md document");

    let manifest = std::fs::read_to_string(dir.join("role.json")).unwrap();
    assert!(manifest.contains("\"Reviewer\""));
    assert!(manifest.contains("Review every diff."));

    std::fs::remove_dir_all(&workspace).ok();
}

#[test]
fn prepare_injects_the_brief_without_a_role() {
    let workspace = std::env::temp_dir().join(format!("piettro-role-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&workspace).unwrap();

    let dir = prepare(&workspace, None, Some("ws-2")).unwrap();
    let agents = std::fs::read_to_string(dir.join("AGENTS.md")).unwrap();
    assert!(agents.contains(&capability_brief()));
    assert!(agents.contains("Workspace id: ws-2"));
    assert!(!agents.contains("# Role:"));
    assert!(dir.join("CLAUDE.md").is_file());
    assert!(!dir.join("role.json").exists());

    std::fs::remove_dir_all(&workspace).ok();
}

#[test]
fn prepare_rejects_an_invalid_role_before_writing() {
    let workspace = std::env::temp_dir().join(format!("piettro-role-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&workspace).unwrap();

    let err = prepare(&workspace, Some(&role("Reviewer", "  ")), None).unwrap_err();
    assert_eq!(err.code(), "invalid_input");
    assert!(
        !workspace.join(ROLE_ROOT).exists(),
        "nothing should be written for an invalid role"
    );

    std::fs::remove_dir_all(&workspace).ok();
}

#[test]
fn the_document_uses_a_custom_name_fallback() {
    let document = document(&role("   ", "Review every diff."));
    assert!(document.contains("# Role: Custom role"));
}
