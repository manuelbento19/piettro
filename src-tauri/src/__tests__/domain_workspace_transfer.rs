use std::collections::HashMap;

use serde_json::json;

use super::*;
use crate::domain::node::CanvasNode;

fn node_with_data(data: Value) -> CanvasNode {
    CanvasNode {
        id: "n-1".into(),
        kind: "agent".into(),
        title: None,
        position_x: 0.0,
        position_y: 0.0,
        width: None,
        height: None,
        z_index: 0,
        data,
    }
}

fn valid_file() -> WorkspaceFile {
    WorkspaceFile {
        format: FORMAT.into(),
        version: VERSION,
        exported_at: "2026-01-01T00:00:00Z".into(),
        app_version: "1.2.2".into(),
        workspace: WorkspaceFileWorkspace {
            name: "Simple App".into(),
            icon: Some(WorkspaceIcon::Code),
            color: Some(WorkspaceColor::Cobalt),
            project_path: "/tmp/simple-app".into(),
            viewport: WorkspaceFileViewport::default(),
        },
        canvas: WorkspaceFileCanvas {
            nodes: vec![node_with_data(json!({ "promptIds": [] }))],
            edges: vec![],
        },
        presets: vec![WorkspaceFilePreset {
            id: "p-1".into(),
            name: "Default".into(),
            provider: "opencode".into(),
            config: AgentLaunchConfig {
                model: Some("anthropic/claude-sonnet-4".into()),
                agent: None,
            },
        }],
        prompts: vec![WorkspaceFilePrompt {
            id: "pr-1".into(),
            name: "Master".into(),
            content: "Coordinate the team.".into(),
        }],
    }
}

#[test]
fn valid_file_passes_validation() {
    validate(&valid_file()).expect("valid file");
}

#[test]
fn wrong_format_is_rejected() {
    let mut file = valid_file();
    file.format = "something-else".into();
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn unsupported_version_is_rejected() {
    let mut file = valid_file();
    file.version = VERSION + 1;
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn blank_or_long_workspace_name_is_rejected() {
    let mut file = valid_file();
    file.workspace.name = "   ".into();
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");

    let mut file = valid_file();
    file.workspace.name = "a".repeat(MAX_NAME_LEN + 1);
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn invalid_viewport_is_rejected() {
    let mut file = valid_file();
    file.workspace.viewport.zoom = 0.0;
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");

    let mut file = valid_file();
    file.workspace.viewport.x = f64::NAN;
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn duplicate_preset_and_prompt_ids_are_rejected() {
    let mut file = valid_file();
    file.presets.push(file.presets[0].clone());
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");

    let mut file = valid_file();
    file.prompts.push(file.prompts[0].clone());
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn node_kind_and_edge_validation_still_apply() {
    let mut file = valid_file();
    file.canvas.nodes[0].kind = "malware".into();
    assert_eq!(validate(&file).unwrap_err().code(), "invalid_input");
}

#[test]
fn remap_node_data_rewrites_references_and_drops_orphans() {
    let mut data = json!({
        "presetId": "old-preset",
        "promptIds": ["old-prompt", "missing"],
        "roleText": "keep me",
        "provider": "opencode"
    });
    let presets = HashMap::from([("old-preset".to_string(), "new-preset".to_string())]);
    let prompts = HashMap::from([("old-prompt".to_string(), "new-prompt".to_string())]);

    remap_node_data(&mut data, &presets, &prompts);

    assert_eq!(data["presetId"], "new-preset");
    assert_eq!(data["promptIds"], json!(["new-prompt"]));
    assert_eq!(data["roleText"], "keep me");
    assert_eq!(data["provider"], "opencode");
}

#[test]
fn remap_node_data_removes_unmapped_references() {
    let mut data = json!({ "presetId": "gone", "promptIds": ["gone"] });
    remap_node_data(&mut data, &HashMap::new(), &HashMap::new());

    assert!(data.get("presetId").is_none());
    assert_eq!(data["promptIds"], json!([]));
}

#[test]
fn remap_node_data_ignores_non_object_payloads() {
    let mut data = json!("plain text");
    remap_node_data(&mut data, &HashMap::new(), &HashMap::new());
    assert_eq!(data, json!("plain text"));
}

#[test]
fn summary_counts_node_kinds() {
    let mut file = valid_file();
    file.canvas.nodes = vec![
        node_with_data(json!({})),
        CanvasNode {
            id: "n-2".into(),
            kind: "note".into(),
            title: None,
            position_x: 0.0,
            position_y: 0.0,
            width: None,
            height: None,
            z_index: 1,
            data: json!({}),
        },
        CanvasNode {
            id: "n-3".into(),
            kind: "terminal".into(),
            title: None,
            position_x: 0.0,
            position_y: 0.0,
            width: None,
            height: None,
            z_index: 2,
            data: json!({}),
        },
        CanvasNode {
            id: "n-4".into(),
            kind: "browser".into(),
            title: None,
            position_x: 0.0,
            position_y: 0.0,
            width: None,
            height: None,
            z_index: 3,
            data: json!({ "url": "http://localhost:3000" }),
        },
    ];
    file.canvas.edges = vec![CanvasEdge {
        id: "e-1".into(),
        source_id: "n-1".into(),
        target_id: "n-2".into(),
        source_handle: None,
        target_handle: None,
    }];

    let summary = summary(&file);
    assert_eq!(summary.name, "Simple App");
    assert_eq!(summary.counts.nodes, 4);
    assert_eq!(summary.counts.agents, 1);
    assert_eq!(summary.counts.notes, 1);
    assert_eq!(summary.counts.terminals, 1);
    assert_eq!(summary.counts.browsers, 1);
    assert_eq!(summary.counts.edges, 1);
    assert_eq!(summary.counts.presets, 1);
    assert_eq!(summary.counts.prompts, 1);
}
