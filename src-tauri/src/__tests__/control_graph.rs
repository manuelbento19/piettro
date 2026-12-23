use serde_json::json;

use super::*;

fn nodes() -> Vec<Value> {
    vec![
        json!({ "id": "a", "type": "agent" }),
        json!({ "id": "t", "type": "terminal" }),
        json!({ "id": "n", "type": "note" }),
    ]
}

#[test]
fn reconcile_builds_a_sorted_graph_and_reports_deltas() {
    let mut cache = GraphCache::new();
    let first = reconcile(
        &mut cache,
        "ws-1",
        &nodes(),
        &[json!({ "id": "e-1", "source": "a", "target": "t" })],
    )
    .unwrap();
    assert_eq!(first.added, 0);
    assert_eq!(first.edges.len(), 1);

    let second = reconcile(
        &mut cache,
        "ws-1",
        &nodes(),
        &[
            json!({ "id": "e-2", "source": "t", "target": "a" }),
            json!({ "id": "e-1", "source": "a", "target": "t" }),
        ],
    )
    .unwrap();
    assert_eq!(second.added, 1);
    assert_eq!(second.removed, 0);
    assert_eq!(second.edges[0].id, "e-1");
    assert_eq!(second.edges[1].id, "e-2");
}

#[test]
fn reconcile_rejects_notes_and_self_loops() {
    let mut cache = GraphCache::new();
    let note = reconcile(
        &mut cache,
        "ws-1",
        &nodes(),
        &[json!({ "id": "e-1", "source": "a", "target": "n" })],
    )
    .unwrap_err();
    assert_eq!(note.code, "invalid_input");

    let loop_edge = reconcile(
        &mut cache,
        "ws-1",
        &nodes(),
        &[json!({ "id": "e-2", "source": "a", "target": "a" })],
    )
    .unwrap_err();
    assert_eq!(loop_edge.code, "invalid_input");
}

#[test]
fn insert_and_remove_update_the_cache() {
    let mut cache = GraphCache::new();
    let edge = GraphEdge {
        id: "e-1".into(),
        source: "a".into(),
        target: "t".into(),
        source_handle: None,
        target_handle: None,
    };
    insert(&mut cache, "ws-1", edge).unwrap();
    assert!(
        insert(
            &mut cache,
            "ws-1",
            GraphEdge {
                id: "e-2".into(),
                source: "a".into(),
                target: "t".into(),
                source_handle: None,
                target_handle: None,
            }
        )
        .is_err()
    );
    remove(&mut cache, "ws-1", "e-1");
    assert!(cache["ws-1"].is_empty());
    remove(&mut cache, "ws-1", "missing");
    remove(&mut cache, "missing", "e-1");
}
