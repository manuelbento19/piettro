use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use super::*;
use crate::utils::generate_uuid;

struct TempDir {
    path: PathBuf,
}

impl TempDir {
    fn new(label: &str) -> Self {
        let path = std::env::temp_dir().join(format!("piettro-git-{label}-{}", generate_uuid()));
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

fn git(dir: &Path, args: &[&str]) -> String {
    let output = Command::new("git")
        .current_dir(dir)
        .args(args)
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .expect("run git");
    assert!(
        output.status.success(),
        "git {:?} failed: {}",
        args,
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8_lossy(&output.stdout).into_owned()
}

fn init_repo(dir: &Path) {
    git(dir, &["init", "-q", "-b", "main"]);
    git(dir, &["config", "user.email", "test@piettro.dev"]);
    git(dir, &["config", "user.name", "Piettro Test"]);
    git(dir, &["config", "commit.gpgsign", "false"]);
}

fn write_file(dir: &Path, relative: &str, content: &str) {
    let path = dir.join(relative);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).expect("create parent");
    }
    fs::write(path, content).expect("write test file");
}

fn commit_all(dir: &Path, message: &str) {
    git(dir, &["add", "-A"]);
    git(dir, &["commit", "-q", "-m", message]);
}

fn file<'a>(status: &'a GitStatus, path: &str) -> &'a GitFileChange {
    status
        .files
        .iter()
        .find(|entry| entry.path == path)
        .unwrap_or_else(|| panic!("missing status entry for {path}: {:?}", status.files))
}

#[test]
fn status_reports_non_repository_and_clean_repository() {
    let dir = TempDir::new("status");
    let initial = status(dir.path()).expect("status");
    assert!(!initial.repository);
    assert!(initial.files.is_empty());

    init_repo(dir.path());
    let current = status(dir.path()).expect("status");
    assert!(current.repository);
    assert_eq!(current.branch.as_deref(), Some("main"));
    assert!(!current.detached);
    assert!(current.files.is_empty());
    let root = PathBuf::from(current.root.expect("root"));
    assert_eq!(
        root.canonicalize().unwrap(),
        dir.path().canonicalize().unwrap()
    );
}

#[test]
fn init_creates_a_main_branch_repository_and_is_idempotent() {
    let dir = TempDir::new("init");
    write_file(dir.path(), "first.txt", "first\n");
    assert!(!status(dir.path()).expect("status").repository);

    let initialized = init(dir.path()).expect("init");
    assert!(initialized.repository);
    assert_eq!(initialized.branch.as_deref(), Some("main"));
    assert_eq!(initialized.files.len(), 1);
    assert!(file(&initialized, "first.txt").untracked);

    let list = branches(dir.path()).expect("branches");
    assert_eq!(list.len(), 1);
    assert_eq!(list[0].name, "main");
    assert!(list[0].current);

    let again = init(dir.path()).expect("idempotent init");
    assert!(again.repository);
    assert_eq!(again.files.len(), 1);

    let missing = init(&dir.path().join("missing")).expect_err("missing directory");
    assert_eq!(missing.code(), "invalid_input");
}

#[test]
fn status_parses_staged_unstaged_untracked_rename_and_spaces() {
    let dir = TempDir::new("parse");
    init_repo(dir.path());
    write_file(dir.path(), "a.txt", "a\n");
    write_file(dir.path(), "keep.txt", "keep\n");
    write_file(dir.path(), "space name.txt", "space\n");
    commit_all(dir.path(), "init");

    git(dir.path(), &["mv", "a.txt", "moved.txt"]);
    write_file(dir.path(), "keep.txt", "keep changed\n");
    write_file(dir.path(), "space name.txt", "space changed\n");
    write_file(dir.path(), "new.txt", "new\n");
    write_file(dir.path(), "staged.txt", "staged\n");
    stage(dir.path(), &["staged.txt".into()]).expect("stage");

    let entries = status(dir.path()).expect("status");
    let moved = file(&entries, "moved.txt");
    assert_eq!(moved.original_path.as_deref(), Some("a.txt"));
    assert_eq!(moved.index_status, "R");
    assert!(moved.staged);
    assert!(!moved.unstaged);

    let staged = file(&entries, "staged.txt");
    assert_eq!(staged.index_status, "A");
    assert!(staged.staged);
    assert!(!staged.unstaged);
    assert!(!staged.untracked);

    let keep = file(&entries, "keep.txt");
    assert_eq!(keep.worktree_status, "M");
    assert!(!keep.staged);
    assert!(keep.unstaged);

    let spaced = file(&entries, "space name.txt");
    assert_eq!(spaced.worktree_status, "M");
    assert!(spaced.unstaged);

    let untracked = file(&entries, "new.txt");
    assert!(untracked.untracked);
    assert!(untracked.unstaged);
    assert_eq!(untracked.index_status, "?");
}

#[test]
fn stage_unstage_commit_and_diff_roundtrip() {
    let dir = TempDir::new("roundtrip");
    init_repo(dir.path());
    write_file(dir.path(), "a.txt", "first\n");
    commit_all(dir.path(), "init");

    write_file(dir.path(), "a.txt", "first\nchanged\n");
    write_file(dir.path(), "new.txt", "hello\n");

    let tracked_diff = diff(dir.path(), "a.txt", false).expect("tracked diff");
    assert!(tracked_diff.contains("+changed"));
    let untracked_diff = diff(dir.path(), "new.txt", false).expect("untracked diff");
    assert!(untracked_diff.contains("new file mode"));
    assert!(untracked_diff.contains("+hello"));

    stage(dir.path(), &["a.txt".into(), "new.txt".into()]).expect("stage");
    let staged = status(dir.path()).expect("status");
    assert!(file(&staged, "a.txt").staged);
    assert!(file(&staged, "new.txt").staged);
    assert!(!file(&staged, "new.txt").untracked);
    let staged_diff = diff(dir.path(), "a.txt", true).expect("staged diff");
    assert!(staged_diff.contains("+changed"));

    unstage(dir.path(), &["a.txt".into()]).expect("unstage");
    let unstaged = status(dir.path()).expect("status");
    assert!(!file(&unstaged, "a.txt").staged);
    assert!(file(&unstaged, "a.txt").unstaged);
    assert!(file(&unstaged, "new.txt").staged);

    stage(dir.path(), &["a.txt".into()]).expect("restage");
    let hash = commit(dir.path(), "second commit").expect("commit");
    assert!(!hash.is_empty());
    let clean = status(dir.path()).expect("status");
    assert!(clean.files.is_empty());

    let no_changes = commit(dir.path(), "again").expect_err("no staged changes");
    assert_eq!(no_changes.code(), "invalid_input");
    let empty_message = commit(dir.path(), "   ").expect_err("empty message");
    assert_eq!(empty_message.code(), "invalid_input");
}

#[test]
fn unstage_works_before_the_first_commit() {
    let dir = TempDir::new("unborn");
    init_repo(dir.path());
    write_file(dir.path(), "first.txt", "first\n");
    stage(dir.path(), &["first.txt".into()]).expect("stage");
    assert!(file(&status(dir.path()).expect("status"), "first.txt").staged);

    unstage(dir.path(), &["first.txt".into()]).expect("unstage");
    let entries = status(dir.path()).expect("status");
    let entry = file(&entries, "first.txt");
    assert!(!entry.staged);
    assert!(entry.untracked);
}

#[test]
fn branches_can_be_listed_created_and_switched() {
    let dir = TempDir::new("branches");
    init_repo(dir.path());
    let unborn = branches(dir.path()).expect("unborn branches");
    assert_eq!(unborn.len(), 1);
    assert_eq!(unborn[0].name, "main");
    assert!(unborn[0].current);

    write_file(dir.path(), "a.txt", "a\n");
    commit_all(dir.path(), "init");

    create_branch(dir.path(), "feature").expect("create branch");
    let list = branches(dir.path()).expect("branches");
    let current: Vec<&str> = list
        .iter()
        .filter(|branch| branch.current)
        .map(|branch| branch.name.as_str())
        .collect();
    assert_eq!(current, ["feature"]);

    switch_branch(dir.path(), "main").expect("switch");
    let list = branches(dir.path()).expect("branches");
    assert!(
        list.iter()
            .any(|branch| branch.name == "main" && branch.current)
    );

    let missing = switch_branch(dir.path(), "nope").expect_err("missing branch");
    assert_eq!(missing.code(), "git_error");
    let invalid = create_branch(dir.path(), "bad name").expect_err("invalid name");
    assert_eq!(invalid.code(), "invalid_input");
}

#[test]
fn fetch_pull_and_push_against_a_local_remote() {
    let remote = TempDir::new("remote");
    git(remote.path(), &["init", "--bare", "-q", "-b", "main"]);

    let first = TempDir::new("first");
    init_repo(first.path());
    write_file(first.path(), "a.txt", "one\n");
    commit_all(first.path(), "first");
    git(
        first.path(),
        &["remote", "add", "origin", remote.path().to_str().unwrap()],
    );
    push(first.path()).expect("initial push sets upstream");

    let synced = status(first.path()).expect("status");
    assert_eq!(synced.upstream.as_deref(), Some("origin/main"));
    assert_eq!((synced.ahead, synced.behind), (0, 0));

    let second = TempDir::new("second");
    git(
        second.path(),
        &["clone", "-q", remote.path().to_str().unwrap(), "."],
    );
    git(second.path(), &["config", "user.email", "test@piettro.dev"]);
    git(second.path(), &["config", "user.name", "Piettro Test"]);
    git(second.path(), &["config", "commit.gpgsign", "false"]);
    write_file(second.path(), "b.txt", "two\n");
    commit_all(second.path(), "second");
    git(second.path(), &["push", "-q", "origin", "main"]);

    fetch(first.path()).expect("fetch");
    let behind = status(first.path()).expect("status");
    assert_eq!(behind.behind, 1);
    pull(first.path()).expect("pull");
    assert_eq!(
        fs::read_to_string(first.path().join("b.txt")).unwrap(),
        "two\n"
    );
    let synced = status(first.path()).expect("status");
    assert_eq!((synced.ahead, synced.behind), (0, 0));

    write_file(first.path(), "c.txt", "three\n");
    commit_all(first.path(), "third");
    push(first.path()).expect("push with upstream");
    let after = status(first.path()).expect("status");
    assert_eq!(after.ahead, 0);
}

#[test]
fn reject_unsafe_paths_and_note_binary_untracked_files() {
    let dir = TempDir::new("paths");
    init_repo(dir.path());
    write_file(dir.path(), "a.txt", "a\n");
    commit_all(dir.path(), "init");

    let parent = stage(dir.path(), &["../escape.txt".into()]).expect_err("parent path");
    assert_eq!(parent.code(), "invalid_input");
    let absolute = stage(dir.path(), &["/tmp/absolute.txt".into()]).expect_err("absolute path");
    assert_eq!(absolute.code(), "invalid_input");

    fs::write(dir.path().join("binary.bin"), [0u8, 1, 2, 3]).unwrap();
    let binary = diff(dir.path(), "binary.bin", false).expect("binary diff");
    assert!(binary.contains("Binary file"));
}
