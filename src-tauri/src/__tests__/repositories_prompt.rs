use super::*;

fn setup() -> PromptRepo {
    let db = Db::open_in_memory().expect("in-memory db");
    db.with_conn(|conn| {
        conn.execute("DELETE FROM prompts", [])?;
        Ok(())
    })
    .expect("clear seeded prompts");
    PromptRepo::new(db)
}

#[test]
fn create_list_roundtrip() {
    let repo = setup();
    let prompt = repo
        .create("  Reviewer  ".into(), "  Review every diff.  ".into())
        .expect("create");

    assert_eq!(prompt.name, "Reviewer");
    assert_eq!(prompt.content, "Review every diff.");
    assert!(!prompt.id.is_empty());
    assert_eq!(repo.list().unwrap(), vec![prompt]);
}

#[test]
fn list_orders_by_name_case_insensitively() {
    let repo = setup();
    repo.create("beta".into(), "b".into()).unwrap();
    repo.create("alpha".into(), "a".into()).unwrap();
    repo.create("Charlie".into(), "c".into()).unwrap();

    let names: Vec<String> = repo.list().unwrap().into_iter().map(|p| p.name).collect();
    assert_eq!(names, ["alpha", "beta", "Charlie"]);
}

#[test]
fn update_changes_fields() {
    let repo = setup();
    let prompt = repo.create("Draft".into(), "Old".into()).unwrap();

    let updated = repo
        .update(prompt.id.clone(), "  Final  ".into(), "  New  ".into())
        .unwrap();

    assert_eq!(updated.id, prompt.id);
    assert_eq!(updated.name, "Final");
    assert_eq!(updated.content, "New");
    assert_eq!(repo.list().unwrap(), vec![updated]);
}

#[test]
fn delete_removes_and_missing_is_not_found() {
    let repo = setup();
    let prompt = repo.create("Draft".into(), "Old".into()).unwrap();

    repo.delete(prompt.id.clone()).unwrap();
    assert!(repo.list().unwrap().is_empty());
    assert_eq!(repo.delete(prompt.id).unwrap_err().code(), "not_found");
    assert_eq!(
        repo.update("missing".into(), "x".into(), "y".into())
            .unwrap_err()
            .code(),
        "not_found"
    );
}

#[test]
fn create_and_update_reject_invalid_input() {
    let repo = setup();
    assert_eq!(
        repo.create("  ".into(), "ok".into()).unwrap_err().code(),
        "invalid_input"
    );
    assert_eq!(
        repo.create("Name".into(), "  ".into()).unwrap_err().code(),
        "invalid_input"
    );

    let prompt = repo.create("Name".into(), "ok".into()).unwrap();
    assert_eq!(
        repo.update(prompt.id.clone(), "".into(), "ok".into())
            .unwrap_err()
            .code(),
        "invalid_input"
    );
    assert_eq!(
        repo.update("  ".into(), "Name".into(), "ok".into())
            .unwrap_err()
            .code(),
        "invalid_input"
    );
}
