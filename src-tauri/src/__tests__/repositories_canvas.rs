use super::*;
use crate::repositories::workspace::WorkspaceRepo;

fn setup() -> (CanvasRepo, String) {
    let db = Db::open_in_memory().expect("in-memory db");
    let workspaces = WorkspaceRepo::new(db.clone());
    let workspace = workspaces
        .create(
            "Test".into(),
            std::env::temp_dir().to_string_lossy().into_owned(),
            None,
            None,
        )
        .expect("workspace");
    (CanvasRepo::new(db), workspace.id)
}

fn node(id: &str) -> CanvasNode {
    CanvasNode {
        id: id.to_string(),
        kind: "terminal".to_string(),
        title: Some("Shell".to_string()),
        position_x: 10.0,
        position_y: 20.0,
        width: Some(480.0),
        height: Some(320.0),
        z_index: 0,
        data: serde_json::json!({ "cwd": "/tmp/project" }),
    }
}

fn edge(id: &str, source: &str, target: &str) -> CanvasEdge {
    CanvasEdge {
        id: id.to_string(),
        source_id: source.to_string(),
        target_id: target.to_string(),
        source_handle: None,
        target_handle: None,
    }
}

#[test]
fn save_then_load_roundtrips() {
    let (repo, ws) = setup();
    let nodes = vec![node("n-1"), node("n-2")];
    let edges = vec![edge("e-1", "n-1", "n-2")];
    repo.save(&ws, &nodes, &edges).expect("save");

    let canvas = repo.load(&ws).expect("load");
    assert_eq!(canvas.nodes.len(), 2);
    assert_eq!(canvas.edges.len(), 1);
    assert_eq!(canvas.edges[0].source_id, "n-1");
    assert_eq!(canvas.nodes[0].data["cwd"], "/tmp/project");
}

#[test]
fn z_order_roundtrips_in_stacking_order() {
    let (repo, ws) = setup();
    // Saved out of order on purpose; load must restore ascending z-order.
    let mut bottom = node("n-bottom");
    bottom.z_index = 0;
    let mut middle = node("n-middle");
    middle.z_index = 1;
    let mut top = node("n-top");
    top.z_index = 2;

    repo.save(&ws, &[top, bottom, middle], &[]).expect("save");
    let canvas = repo.load(&ws).expect("load");

    let order: Vec<&str> = canvas.nodes.iter().map(|n| n.id.as_str()).collect();
    assert_eq!(order, ["n-bottom", "n-middle", "n-top"]);
    assert_eq!(canvas.nodes[2].z_index, 2);
}

#[test]
fn equal_z_index_orders_by_id_and_survives_edits() {
    let (repo, ws) = setup();
    repo.save(&ws, &[node("n-b"), node("n-a")], &[]).unwrap();

    let order = |repo: &CanvasRepo| -> Vec<String> {
        repo.load(&ws)
            .unwrap()
            .nodes
            .iter()
            .map(|n| n.id.clone())
            .collect()
    };

    // Same layer (z_index 0) must resolve deterministically by id.
    assert_eq!(order(&repo), ["n-a", "n-b"]);

    // A content-only edit of n-b must not change the stacking order.
    let mut edited = node("n-b");
    edited.title = Some("Renamed".to_string());
    repo.save(&ws, &[edited, node("n-a")], &[]).unwrap();
    assert_eq!(order(&repo), ["n-a", "n-b"]);
}

#[test]
fn save_replaces_the_previous_canvas() {
    let (repo, ws) = setup();
    repo.save(&ws, &[node("n-1")], &[]).unwrap();
    repo.save(&ws, &[node("n-2")], &[]).unwrap();
    let canvas = repo.load(&ws).unwrap();
    assert_eq!(canvas.nodes.len(), 1);
    assert_eq!(canvas.nodes[0].id, "n-2");
}

#[test]
fn load_of_a_missing_workspace_is_not_found() {
    let db = Db::open_in_memory().unwrap();
    let repo = CanvasRepo::new(db);
    assert_eq!(repo.load("nope").unwrap_err().code(), "not_found");
}

#[test]
fn browser_node_kind_is_accepted() {
    let (repo, ws) = setup();
    let mut browser = node("n-browser");
    browser.kind = "browser".to_string();
    browser.title = Some("Browser".to_string());
    browser.data = serde_json::json!({ "url": "http://localhost:3000" });

    repo.save(&ws, &[browser], &[]).expect("save browser node");

    let canvas = repo.load(&ws).expect("load");
    assert_eq!(canvas.nodes[0].kind, "browser");
    assert_eq!(canvas.nodes[0].data["url"], "http://localhost:3000");
}

#[test]
fn unknown_node_kind_is_rejected() {
    let (repo, ws) = setup();
    let mut n = node("n-1");
    n.kind = "malware".to_string();
    assert_eq!(
        repo.save(&ws, &[n], &[]).unwrap_err().code(),
        "invalid_input"
    );
}

#[test]
fn edge_to_unknown_node_is_rejected() {
    let (repo, ws) = setup();
    let err = repo
        .save(&ws, &[node("n-1")], &[edge("e-1", "n-1", "ghost")])
        .unwrap_err();
    assert_eq!(err.code(), "invalid_input");
}

#[test]
fn duplicate_node_ids_are_rejected() {
    let (repo, ws) = setup();
    let err = repo
        .save(&ws, &[node("dup"), node("dup")], &[])
        .unwrap_err();
    assert_eq!(err.code(), "invalid_input");
}

#[test]
fn non_finite_position_is_rejected() {
    let (repo, ws) = setup();
    let mut n = node("n-1");
    n.position_x = f64::NAN;
    assert_eq!(
        repo.save(&ws, &[n], &[]).unwrap_err().code(),
        "invalid_input"
    );
}

#[test]
fn failed_save_rolls_back_without_corruption() {
    let (repo, ws) = setup();
    repo.save(&ws, &[node("n-1")], &[]).unwrap();
    // This save fails validation before touching the transaction.
    let mut bad = node("n-2");
    bad.position_y = f64::INFINITY;
    assert!(repo.save(&ws, &[bad], &[]).is_err());
    // The previous canvas is intact.
    assert_eq!(repo.load(&ws).unwrap().nodes.len(), 1);
}

#[test]
fn large_canvas_saves_and_loads_quickly() {
    let (repo, ws) = setup();
    let count = 500usize;
    let nodes: Vec<CanvasNode> = (0..count).map(|i| node(&format!("n-{i}"))).collect();
    let edges: Vec<CanvasEdge> = (0..count - 1)
        .map(|i| {
            edge(
                &format!("e-{i}"),
                &format!("n-{i}"),
                &format!("n-{}", i + 1),
            )
        })
        .collect();

    let started = std::time::Instant::now();
    repo.save(&ws, &nodes, &edges).expect("save large canvas");
    let canvas = repo.load(&ws).expect("load large canvas");
    let elapsed = started.elapsed();

    assert_eq!(canvas.nodes.len(), count);
    assert_eq!(canvas.edges.len(), count - 1);
    assert!(
        elapsed.as_secs() < 5,
        "canvas round-trip took {elapsed:?}, too slow"
    );
}
