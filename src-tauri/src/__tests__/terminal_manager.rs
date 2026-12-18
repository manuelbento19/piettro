#![cfg(unix)]

use super::*;
use crate::terminal::launch::{default_shell, resolve_launch};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[test]
fn spec_requires_a_working_directory() {
    let mut spec = shell_spec();
    spec.cwd = None;
    assert_eq!(spec.validated().unwrap_err().code(), "invalid_input");
}

#[test]
fn session_receives_its_session_id() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let mut spec = shell_spec();
    spec.workspace_id = Some("ws-1".into());

    let info = manager
        .start(&spec, collector.clone())
        .expect("session should start");
    assert!(
        drive(
            &manager,
            &info.id,
            b"printf '%s' \"$PIETTRO_SESSION_ID\"; exit 0\n",
            &collector,
            None,
            Duration::from_secs(20),
        ),
        "session should exit within the timeout"
    );
    assert!(
        collector.output().contains(&info.id),
        "output was: {:?}",
        collector.output()
    );
}

#[derive(Default)]
struct Collector {
    output: Mutex<Vec<u8>>,
    exit: Mutex<Option<(Option<i32>, Option<String>)>>,
}

impl Collector {
    fn exited(&self) -> bool {
        self.exit.lock().unwrap().is_some()
    }

    fn exit(&self) -> Option<(Option<i32>, Option<String>)> {
        self.exit.lock().unwrap().clone()
    }

    fn output(&self) -> String {
        String::from_utf8_lossy(&self.output.lock().unwrap()).into_owned()
    }
}

impl TerminalSink for Collector {
    fn output(&self, bytes: &[u8]) {
        self.output.lock().unwrap().extend_from_slice(bytes);
    }
    fn exit(&self, code: Option<i32>, signal: Option<String>) {
        *self.exit.lock().unwrap() = Some((code, signal));
    }
    fn error(&self, _message: &str) {}
}

fn wait_until(mut done: impl FnMut() -> bool, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if done() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    done()
}

fn drive(
    manager: &TerminalManager,
    id: &str,
    command: &[u8],
    collector: &Collector,
    expected_output: Option<&str>,
    timeout: Duration,
) -> bool {
    wait_until(
        || {
            let _ = manager.write(id, command);
            match expected_output {
                Some(needle) => collector.output().contains(needle),
                None => collector.exited(),
            }
        },
        timeout,
    )
}

fn shell_spec() -> TerminalSpec {
    TerminalSpec {
        kind: SessionKind::Shell,
        provider: None,
        config: None,
        role: None,
        cwd: Some(std::env::temp_dir().to_string_lossy().to_string()),
        node_id: None,
        workspace_id: None,
        cols: 80,
        rows: 24,
    }
}

#[test]
fn default_shell_exists() {
    let shell = default_shell().expect("a shell should be resolvable");
    assert!(shell.is_file(), "{} should exist", shell.display());
}

#[test]
fn agent_program_resolution_is_allowlisted() {
    let provider = crate::agents::provider("opencode").expect("opencode should be registered");
    match provider.resolve_program() {
        Ok(path) => assert!(path.is_file()),
        Err(error) => assert_eq!(error.code(), "provider_not_installed"),
    }
}

#[test]
fn agent_spec_requires_a_known_provider() {
    for provider in [None, Some("definitely-not-registered".to_string())] {
        let spec = TerminalSpec {
            kind: SessionKind::Agent,
            provider,
            config: None,
            role: None,
            cwd: None,
            node_id: None,
            workspace_id: None,
            cols: 80,
            rows: 24,
        };
        assert_eq!(resolve_launch(&spec).unwrap_err().code(), "invalid_input");
    }
}

#[test]
fn agent_spec_rejects_unsafe_config() {
    let spec = TerminalSpec {
        kind: SessionKind::Agent,
        provider: Some("opencode".into()),
        config: Some(crate::domain::agent_preset::AgentLaunchConfig {
            model: Some("--dangerous".into()),
            agent: None,
        }),
        role: None,
        cwd: None,
        node_id: None,
        workspace_id: None,
        cols: 80,
        rows: 24,
    };
    assert_eq!(resolve_launch(&spec).unwrap_err().code(), "invalid_input");
}

#[test]
fn spawns_session_streams_output_and_reports_exit() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());

    let info = manager
        .start(&shell_spec(), collector.clone())
        .expect("session should start");
    assert!(!info.id.is_empty());
    assert_eq!(manager.list().len(), 1);

    assert!(
        drive(
            &manager,
            &info.id,
            b"printf 'PIETTRO_%s\\n' OK; exit 7\n",
            &collector,
            None,
            Duration::from_secs(20),
        ),
        "session should exit within the timeout"
    );

    let output = collector.output();
    assert!(output.contains("PIETTRO_OK"), "output was: {output:?}");
    assert_eq!(collector.exit().unwrap().0, Some(7));
    assert!(wait_until(
        || manager.list().is_empty(),
        Duration::from_secs(20)
    ));
}

#[test]
fn writing_to_unknown_session_is_an_error() {
    let manager = TerminalManager::new();
    let error = manager.write("does-not-exist", b"x").unwrap_err();
    assert_eq!(error.code(), "session_not_found");
}

#[test]
fn finds_a_session_by_canvas_node() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let mut spec = shell_spec();
    spec.node_id = Some("node-1".into());

    let info = manager
        .start(&spec, collector.clone())
        .expect("session should start");

    assert_eq!(manager.find_by_node("node-1").unwrap().id, info.id);
    assert!(manager.find_by_node("node-2").is_none());

    manager.kill(&info.id).expect("kill should succeed");
    assert!(wait_until(
        || manager.find_by_node("node-1").is_none(),
        Duration::from_secs(20)
    ));
}

#[test]
fn starting_the_same_node_reuses_the_live_session() {
    let manager = TerminalManager::new();
    let first = Arc::new(Collector::default());
    let second = Arc::new(Collector::default());
    let mut spec = shell_spec();
    spec.node_id = Some("node-idempotent".into());

    let info = manager
        .start(&spec, first.clone())
        .expect("session should start");
    let again = manager
        .start(&spec, second)
        .expect("a second start should attach instead of spawning");

    assert_eq!(again.id, info.id);
    assert_eq!(manager.list().len(), 1);

    manager.kill(&info.id).expect("kill should succeed");
    assert!(wait_until(
        || manager.list().is_empty(),
        Duration::from_secs(20)
    ));
}

#[test]
fn kills_a_session_by_canvas_node() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let mut spec = shell_spec();
    spec.node_id = Some("node-kill".into());

    manager
        .start(&spec, collector.clone())
        .expect("session should start");

    manager
        .kill_by_node("node-kill")
        .expect("kill by node should succeed");

    assert!(wait_until(|| collector.exited(), Duration::from_secs(20)));
    assert!(wait_until(
        || manager.find_by_node("node-kill").is_none(),
        Duration::from_secs(20)
    ));
    manager
        .kill_by_node("missing")
        .expect("killing a missing node should be a no-op");
}

#[test]
fn attached_sink_receives_replay_and_live_output() {
    let manager = TerminalManager::new();
    let first = Arc::new(Collector::default());
    let mut spec = shell_spec();
    spec.node_id = Some("node-attach".into());

    let info = manager
        .start(&spec, first.clone())
        .expect("session should start");
    manager
        .write(
            &info.id,
            b"printf 'BEFORE\\n'; read line; printf 'AFTER\\n'; exit 0\n",
        )
        .unwrap();
    assert!(wait_until(
        || first.output().contains("BEFORE"),
        Duration::from_secs(20)
    ));

    let second = Arc::new(Collector::default());
    let attached = manager
        .attach_by_node("node-attach", second.clone())
        .expect("attach should succeed");
    assert_eq!(attached.id, info.id);
    assert!(wait_until(
        || second.output().contains("BEFORE"),
        Duration::from_secs(20)
    ));

    manager.write(&info.id, b"resume\n").unwrap();
    assert!(wait_until(
        || second.output().contains("AFTER") && first.output().contains("AFTER"),
        Duration::from_secs(20)
    ));
    assert!(wait_until(
        || second.exited() && first.exited(),
        Duration::from_secs(20)
    ));
}

#[test]
fn resizing_is_propagated_to_the_pty() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let info = manager
        .start(&shell_spec(), collector.clone())
        .expect("session should start");

    manager
        .resize(&info.id, 100, 40)
        .expect("resize should succeed");

    assert!(
        drive(
            &manager,
            &info.id,
            b"stty size; exit 0\n",
            &collector,
            None,
            Duration::from_secs(20),
        ),
        "session should exit within the timeout"
    );

    let output = collector.output();
    assert!(
        output.contains("40 100"),
        "resize should be reflected by stty, output was: {output:?}"
    );
}

#[test]
fn streams_output_then_kill_stops_and_cleans_up() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let info = manager
        .start(&shell_spec(), collector.clone())
        .expect("session should start");

    assert!(
        drive(
            &manager,
            &info.id,
            b"printf 'STREAM_%s' OK; read line\n",
            &collector,
            Some("STREAM_OK"),
            Duration::from_secs(20),
        ),
        "output should be streamed while the process is still alive"
    );
    assert!(!collector.exited(), "the process should still be running");

    manager.kill(&info.id).expect("kill should succeed");
    assert!(wait_until(|| collector.exited(), Duration::from_secs(20)));
    assert!(wait_until(
        || manager.list().is_empty(),
        Duration::from_secs(20)
    ));
}

#[cfg(unix)]
#[test]
fn abnormal_exit_reports_a_signal() {
    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let info = manager
        .start(&shell_spec(), collector.clone())
        .expect("session should start");

    assert!(
        drive(
            &manager,
            &info.id,
            b"kill -9 $$\n",
            &collector,
            None,
            Duration::from_secs(20),
        ),
        "session should exit within the timeout"
    );

    let (_code, signal) = collector.exit().unwrap();
    assert!(
        signal.is_some(),
        "a signal-terminated process should report a signal"
    );
}

#[test]
fn shutdown_all_terminates_every_session() {
    let manager = TerminalManager::new();
    let mut collectors = Vec::new();
    for _ in 0..3 {
        let collector = Arc::new(Collector::default());
        manager
            .start(&shell_spec(), collector.clone())
            .expect("session should start");
        collectors.push(collector);
    }
    assert_eq!(manager.list().len(), 3);

    manager.shutdown_all();

    for collector in &collectors {
        assert!(
            wait_until(|| collector.exited(), Duration::from_secs(20)),
            "every session should be terminated on shutdown"
        );
    }
}

#[cfg(unix)]
#[test]
fn shutdown_all_kills_background_descendants() {
    use std::process::Command;

    fn process_alive(pid: i32) -> bool {
        Command::new("/bin/kill")
            .arg("-0")
            .arg(pid.to_string())
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }

    fn wait_for_pid_file(path: &std::path::Path, timeout: Duration) -> Option<i32> {
        let start = Instant::now();
        while start.elapsed() < timeout {
            if let Ok(contents) = std::fs::read_to_string(path)
                && let Ok(pid) = contents.trim().parse::<i32>()
            {
                return Some(pid);
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        None
    }

    let dir = std::env::temp_dir().join(format!("piettro-bg-{}", Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();

    let manager = TerminalManager::new();
    let collector = Arc::new(Collector::default());
    let info = manager
        .start(&shell_spec(), collector)
        .expect("session should start");

    let pid_file = dir.join("grandchild");
    let command = format!("sleep 300 & echo $! > {}\n", pid_file.to_string_lossy());
    let deadline = Instant::now() + Duration::from_secs(20);
    let grandchild = loop {
        let _ = manager.write(&info.id, command.as_bytes());
        if let Some(pid) = wait_for_pid_file(&pid_file, Duration::from_secs(2)) {
            break pid;
        }
        assert!(
            Instant::now() < deadline,
            "grandchild PID should be recorded"
        );
    };
    assert!(
        process_alive(grandchild),
        "background job should be running"
    );

    manager.shutdown_all();

    let start = Instant::now();
    while process_alive(grandchild) && start.elapsed() < Duration::from_secs(20) {
        std::thread::sleep(Duration::from_millis(50));
    }
    let survived = process_alive(grandchild);

    let _ = Command::new("/bin/kill")
        .arg("-9")
        .arg(grandchild.to_string())
        .status();
    std::fs::remove_dir_all(&dir).ok();

    assert!(
        !survived,
        "background descendant survived shutdown (pid {grandchild})"
    );
}
