//! Unix process-tree enumeration for graceful shutdown.

use std::collections::HashMap;

/// Return the PIDs of every descendant of `root`, deepest first.
pub fn descendants(root: i32) -> Vec<i32> {
    if root <= 0 {
        return Vec::new();
    }

    let mut children: HashMap<i32, Vec<i32>> = HashMap::new();
    for (pid, ppid) in all_processes() {
        children.entry(ppid).or_default().push(pid);
    }

    let mut ordered = Vec::new();
    let mut stack = children.get(&root).cloned().unwrap_or_default();
    stack.reverse();
    while let Some(pid) = stack.pop() {
        ordered.push(pid);
        if let Some(kids) = children.get(&pid) {
            for kid in kids.iter().rev() {
                stack.push(*kid);
            }
        }
    }
    ordered
}

fn all_processes() -> Vec<(i32, i32)> {
    let Ok(output) = std::process::Command::new("ps")
        .args(["-axo", "pid=,ppid="])
        .output()
    else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }

    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| {
            let mut fields = line.split_whitespace();
            let pid = fields.next()?.parse::<i32>().ok()?;
            let ppid = fields.next()?.parse::<i32>().ok()?;
            Some((pid, ppid))
        })
        .collect()
}

#[cfg(test)]
mod tests {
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
}
