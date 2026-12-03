use super::*;
use serde_json::json;

fn setup() -> SettingsRepo {
    SettingsRepo::new(Db::open_in_memory().expect("in-memory db"))
}

#[test]
fn missing_keys_return_none() {
    assert_eq!(setup().get("theme").unwrap(), None);
}

#[test]
fn values_are_upserted() {
    let repo = setup();
    repo.set("theme", &json!("dark")).unwrap();
    assert_eq!(repo.get("theme").unwrap(), Some(json!("dark")));

    repo.set("theme", &json!("light")).unwrap();
    assert_eq!(repo.get("theme").unwrap(), Some(json!("light")));
}

#[test]
fn values_can_be_any_json_type() {
    let repo = setup();
    repo.set("count", &json!(3)).unwrap();
    repo.set("lastWorkspace", &json!(null)).unwrap();
    repo.set("window", &json!({ "x": 1, "y": 2 })).unwrap();

    assert_eq!(repo.get("count").unwrap(), Some(json!(3)));
    assert_eq!(repo.get("lastWorkspace").unwrap(), Some(json!(null)));
    assert_eq!(repo.get("window").unwrap(), Some(json!({ "x": 1, "y": 2 })));
}
