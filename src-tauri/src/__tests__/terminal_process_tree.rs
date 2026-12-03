use super::*;

#[test]
fn finds_this_process() {
    let processes = all_processes();
    assert!(
        processes
            .iter()
            .any(|(pid, _)| *pid == std::process::id() as i32)
    );
}

#[test]
fn invalid_roots_have_no_descendants() {
    assert!(descendants(0).is_empty());
    assert!(descendants(-1).is_empty());
}

#[cfg(unix)]
#[test]
fn finds_a_spawned_child() {
    let mut child = std::process::Command::new("sleep")
        .arg("30")
        .spawn()
        .expect("spawn sleep");
    let child_pid = child.id() as i32;

    let found = descendants(std::process::id() as i32).contains(&child_pid);

    let _ = child.kill();
    let _ = child.wait();
    assert!(found, "spawned child should be listed as a descendant");
}
