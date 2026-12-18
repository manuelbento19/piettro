use std::fs;
use std::path::{Path, PathBuf};

use super::*;
use crate::domain::agent_preset::AgentLaunchConfig;
use crate::domain::edge::CanvasEdge;
use crate::domain::node::CanvasNode;
use crate::domain::workspace::{WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::WorkspaceFile;
use crate::repositories::agent_preset::AgentPresetRepo;
use crate::repositories::canvas::CanvasRepo;
use crate::repositories::prompt::PromptRepo;
use crate::repositories::workspace::WorkspaceRepo;

struct TempDir {
    path: PathBuf,
}

impl TempDir {
    fn new(label: &str) -> Self {
        let path =
            std::env::temp_dir().join(format!("piettro-transfer-{label}-{}", generate_uuid()));
        fs::create_dir_all(&path).expect("create temp dir");
        Self { path }
    }

    fn path(&self) -> &Path {
        &self.path
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn note_node(id: &str) -> CanvasNode {
    CanvasNode {
        id: id.into(),
        kind: "note".into(),
        title: Some("Plan".into()),
        position_x: 10.0,
        position_y: 20.0,
        width: Some(320.0),
        height: Some(240.0),
        z_index: 0,
        data: serde_json::json!({ "title": "Plan", "content": "# Plan" }),
    }
}

fn agent_node(id: &str, preset_id: &str, prompt_id: &str) -> CanvasNode {
    CanvasNode {
        id: id.into(),
        kind: "agent".into(),
        title: Some("Builder".into()),
        position_x: 100.0,
        position_y: 200.0,
        width: Some(480.0),
        height: Some(320.0),
        z_index: 1,
        data: serde_json::json!({
            "title": "Builder",
            "provider": "opencode",
            "presetId": preset_id,
            "promptIds": [prompt_id],
            "roleText": "You build."
        }),
    }
}

fn terminal_node(id: &str) -> CanvasNode {
    CanvasNode {
        id: id.into(),
        kind: "terminal".into(),
        title: Some("Shell".into()),
        position_x: 300.0,
        position_y: 400.0,
        width: Some(480.0),
        height: Some(320.0),
        z_index: 2,
        data: serde_json::json!({}),
    }
}

fn edge(id: &str, source: &str, target: &str) -> CanvasEdge {
    CanvasEdge {
        id: id.into(),
        source_id: source.into(),
        target_id: target.into(),
        source_handle: Some("out".into()),
        target_handle: Some("in".into()),
    }
}

struct Fixture {
    workspace_id: String,
    preset_id: String,
    prompt_id: String,
}

fn seed_workspace(db: &Db, project_path: &Path) -> Fixture {
    let workspaces = WorkspaceRepo::new(db.clone());
    let workspace = workspaces
        .create(
            "Simple App".into(),
            project_path.to_string_lossy().into_owned(),
            Some(WorkspaceIcon::Code),
            Some(WorkspaceColor::Cobalt),
        )
        .expect("workspace");

    let preset = AgentPresetRepo::new(db.clone())
        .create(
            "Default".into(),
            "opencode".into(),
            AgentLaunchConfig {
                model: Some("anthropic/claude-sonnet-4".into()),
                agent: Some("build".into()),
            },
        )
        .expect("preset");
    let prompt = PromptRepo::new(db.clone())
        .create("Master".into(), "Coordinate the team.".into())
        .expect("prompt");

    // Unreferenced entries must never land in an export.
    AgentPresetRepo::new(db.clone())
        .create(
            "Unused".into(),
            "claude".into(),
            AgentLaunchConfig::default(),
        )
        .expect("unused preset");
    PromptRepo::new(db.clone())
        .create("Unused".into(), "Not on the canvas.".into())
        .expect("unused prompt");

    let canvas = CanvasRepo::new(db.clone());
    canvas
        .save(
            &workspace.id,
            &[
                note_node("note-1"),
                agent_node("agent-1", &preset.id, &prompt.id),
                terminal_node("term-1"),
            ],
            &[edge("edge-1", "agent-1", "term-1")],
        )
        .expect("canvas");

    Fixture {
        workspace_id: workspace.id,
        preset_id: preset.id,
        prompt_id: prompt.id,
    }
}

fn write_raw(path: &Path, content: &[u8]) {
    fs::write(path, content).expect("write fixture file");
}

#[test]
fn export_then_import_roundtrips_into_a_new_database() {
    let project = TempDir::new("project");
    let output = TempDir::new("export");
    let source_db = Db::open_in_memory().expect("source db");
    let fixture = seed_workspace(&source_db, project.path());

    let target = output.path().join("simple-app");
    // Pre-existing file at the destination must be overwritten atomically.
    fs::write(output.path().join("simple-app.piettro"), "old").unwrap();
    let exported_path = TransferRepo::new(source_db.clone())
        .export(&fixture.workspace_id, &target)
        .expect("export");

    assert!(exported_path.ends_with("simple-app.piettro"));
    assert_eq!(
        fs::read_to_string(&exported_path).unwrap().lines().next(),
        Some("{")
    );

    let exported: WorkspaceFile =
        serde_json::from_str(&fs::read_to_string(&exported_path).unwrap()).unwrap();
    assert_eq!(exported.format, workspace_transfer::FORMAT);
    assert_eq!(exported.version, workspace_transfer::VERSION);
    assert_eq!(exported.workspace.name, "Simple App");
    assert_eq!(exported.workspace.icon, Some(WorkspaceIcon::Code));
    assert_eq!(exported.workspace.color, Some(WorkspaceColor::Cobalt));
    assert_eq!(exported.presets.len(), 1, "only referenced preset");
    assert_eq!(exported.presets[0].id, fixture.preset_id);
    assert_eq!(exported.prompts.len(), 1, "only referenced prompt");
    assert_eq!(exported.prompts[0].id, fixture.prompt_id);
    assert_eq!(exported.canvas.nodes.len(), 3);
    assert_eq!(exported.canvas.edges.len(), 1);

    let preview = TransferRepo::inspect(Path::new(&exported_path)).expect("inspect");
    assert_eq!(preview.name, "Simple App");
    assert_eq!(preview.counts.notes, 1);
    assert_eq!(preview.counts.agents, 1);
    assert_eq!(preview.counts.terminals, 1);
    assert_eq!(preview.counts.edges, 1);
    assert_eq!(preview.counts.presets, 1);
    assert_eq!(preview.counts.prompts, 1);

    let destination_db = Db::open_in_memory().expect("destination db");
    let imported = TransferRepo::new(destination_db.clone())
        .import(
            Path::new(&exported_path),
            project.path().to_string_lossy().into_owned(),
            Some("Imported App".into()),
            Some(WorkspaceIcon::Rocket),
            Some(WorkspaceColor::Emerald),
        )
        .expect("import");

    assert_ne!(imported.id, fixture.workspace_id);
    assert_eq!(imported.name, "Imported App");
    assert_eq!(imported.icon, Some(WorkspaceIcon::Rocket));
    assert_eq!(imported.color, Some(WorkspaceColor::Emerald));
    assert!(imported.last_opened_at.is_some());
    assert_eq!(
        WorkspaceRepo::new(destination_db.clone())
            .list()
            .unwrap()
            .len(),
        1
    );

    let canvas = CanvasRepo::new(destination_db.clone())
        .load(&imported.id)
        .expect("load imported canvas");
    assert_eq!(canvas.nodes.len(), 3);
    assert_eq!(canvas.edges.len(), 1);

    let original_node_ids = ["note-1", "agent-1", "term-1"];
    for node in &canvas.nodes {
        assert!(!original_node_ids.contains(&node.id.as_str()));
    }

    let imported_presets = AgentPresetRepo::new(destination_db.clone()).list().unwrap();
    assert_eq!(imported_presets.len(), 1);
    assert_ne!(imported_presets[0].id, fixture.preset_id);
    assert_eq!(
        imported_presets[0].config.model.as_deref(),
        Some("anthropic/claude-sonnet-4")
    );

    let imported_prompts = PromptRepo::new(destination_db.clone()).list().unwrap();
    let custom_prompt = imported_prompts
        .iter()
        .find(|entry| entry.content == "Coordinate the team.")
        .expect("imported prompt");
    assert_ne!(custom_prompt.id, fixture.prompt_id);
    assert_eq!(custom_prompt.name, "Master");

    let agent = canvas
        .nodes
        .iter()
        .find(|node| node.kind == "agent")
        .expect("agent node");
    assert_eq!(agent.data["roleText"], "You build.");
    assert_eq!(agent.data["presetId"], imported_presets[0].id.as_str());
    assert_eq!(
        agent.data["promptIds"],
        serde_json::json!([custom_prompt.id.clone()])
    );

    let note = canvas
        .nodes
        .iter()
        .find(|node| node.kind == "note")
        .expect("note");
    assert_eq!(note.data["content"], "# Plan");

    let imported_edge = &canvas.edges[0];
    assert_ne!(imported_edge.id, "edge-1");
    let agent_id = &agent.id;
    let terminal = canvas
        .nodes
        .iter()
        .find(|node| node.kind == "terminal")
        .expect("terminal");
    assert_eq!(&imported_edge.source_id, agent_id);
    assert_eq!(&imported_edge.target_id, &terminal.id);
    assert_eq!(imported_edge.source_handle.as_deref(), Some("out"));
    assert_eq!(imported_edge.target_handle.as_deref(), Some("in"));
}

#[test]
fn importing_twice_reuses_existing_presets_and_prompts() {
    let project = TempDir::new("project");
    let output = TempDir::new("export");
    let db = Db::open_in_memory().expect("db");
    let fixture = seed_workspace(&db, project.path());

    let path = TransferRepo::new(db.clone())
        .export(
            &fixture.workspace_id,
            &output.path().join("simple-app.piettro"),
        )
        .expect("export");

    let presets_before = AgentPresetRepo::new(db.clone()).list().unwrap().len();
    let prompts_before = PromptRepo::new(db.clone()).list().unwrap().len();
    let workspaces_before = WorkspaceRepo::new(db.clone()).list().unwrap().len();

    let repo = TransferRepo::new(db.clone());
    let first = repo
        .import(
            Path::new(&path),
            project.path().to_string_lossy().into_owned(),
            None,
            None,
            None,
        )
        .expect("first import");
    let second = repo
        .import(
            Path::new(&path),
            project.path().to_string_lossy().into_owned(),
            None,
            None,
            None,
        )
        .expect("second import");

    assert_ne!(first.id, second.id);
    assert_eq!(
        WorkspaceRepo::new(db.clone()).list().unwrap().len(),
        workspaces_before + 2
    );
    assert_eq!(
        AgentPresetRepo::new(db.clone()).list().unwrap().len(),
        presets_before
    );
    assert_eq!(
        PromptRepo::new(db.clone()).list().unwrap().len(),
        prompts_before
    );

    let canvas = CanvasRepo::new(db.clone()).load(&first.id).unwrap();
    let agent = canvas.nodes.iter().find(|n| n.kind == "agent").unwrap();
    assert_eq!(agent.data["presetId"], fixture.preset_id.as_str());
    assert_eq!(
        agent.data["promptIds"],
        serde_json::json!([fixture.prompt_id.clone()])
    );
}

#[test]
fn import_drops_references_to_missing_presets_and_prompts() {
    let project = TempDir::new("project");
    let dir = TempDir::new("orphans");
    let file_path = dir.path().join("orphans.piettro");
    write_raw(
        &file_path,
        br#"{
  "format": "piettro-workspace",
  "version": 1,
  "workspace": { "name": "Orphans", "projectPath": "/nowhere", "viewport": { "x": 0, "y": 0, "zoom": 1 } },
  "canvas": {
    "nodes": [
      {
        "id": "n1",
        "kind": "agent",
        "positionX": 0,
        "positionY": 0,
        "data": { "presetId": "missing-preset", "promptIds": ["missing-prompt"], "roleText": "hi" }
      }
    ],
    "edges": []
  }
}"#,
    );

    let db = Db::open_in_memory().unwrap();
    let imported = TransferRepo::new(db.clone())
        .import(
            &file_path,
            project.path().to_string_lossy().into_owned(),
            None,
            None,
            None,
        )
        .expect("import");

    let canvas = CanvasRepo::new(db).load(&imported.id).unwrap();
    let agent = &canvas.nodes[0];
    assert!(agent.data.get("presetId").is_none());
    assert_eq!(agent.data["promptIds"], serde_json::json!([]));
    assert_eq!(agent.data["roleText"], "hi");
}

#[test]
fn invalid_files_are_rejected_without_side_effects() {
    let project = TempDir::new("project");
    let dir = TempDir::new("invalid");

    let cases: Vec<(&str, Vec<u8>)> = vec![
        (
            "wrong-version.piettro",
            br#"{"format":"piettro-workspace","version":2,"workspace":{"name":"X"},"canvas":{"nodes":[],"edges":[]}}"#.to_vec(),
        ),
        (
            "wrong-format.piettro",
            br#"{"format":"other","version":1,"workspace":{"name":"X"},"canvas":{"nodes":[],"edges":[]}}"#.to_vec(),
        ),
        ("broken-json.piettro", b"not json at all".to_vec()),
        (
            "ghost-edge.piettro",
            br#"{"format":"piettro-workspace","version":1,"workspace":{"name":"X"},"canvas":{"nodes":[{"id":"n1","kind":"note","positionX":0,"positionY":0}],"edges":[{"id":"e1","sourceId":"n1","targetId":"ghost"}]}}"#.to_vec(),
        ),
        ("too-large.piettro", vec![b'a'; MAX_FILE_BYTES + 1]),
    ];

    let db = Db::open_in_memory().unwrap();
    let repo = TransferRepo::new(db.clone());

    for (name, content) in cases {
        let path = dir.path().join(name);
        write_raw(&path, &content);
        assert_eq!(
            TransferRepo::inspect(&path).unwrap_err().code(),
            "invalid_input",
            "{name} should be rejected by inspect"
        );
        assert_eq!(
            repo.import(
                &path,
                project.path().to_string_lossy().into_owned(),
                None,
                None,
                None,
            )
            .unwrap_err()
            .code(),
            "invalid_input",
            "{name} should be rejected by import"
        );
    }

    // A valid file with a missing or blank project folder is rejected too.
    let output = TempDir::new("export");
    let source_db = Db::open_in_memory().unwrap();
    let fixture = seed_workspace(&source_db, project.path());
    let valid = TransferRepo::new(source_db)
        .export(&fixture.workspace_id, &output.path().join("valid.piettro"))
        .unwrap();
    assert_eq!(
        repo.import(
            Path::new(&valid),
            "/definitely/not/here".into(),
            None,
            None,
            None
        )
        .unwrap_err()
        .code(),
        "invalid_input"
    );
    assert_eq!(
        repo.import(Path::new(&valid), "   ".into(), None, None, None)
            .unwrap_err()
            .code(),
        "invalid_input"
    );

    assert!(WorkspaceRepo::new(db.clone()).list().unwrap().is_empty());
}

#[test]
fn exporting_an_unknown_workspace_is_not_found() {
    let dir = TempDir::new("export");
    let db = Db::open_in_memory().unwrap();
    let error = TransferRepo::new(db)
        .export("missing", &dir.path().join("missing.piettro"))
        .unwrap_err();
    assert_eq!(error.code(), "not_found");
}
