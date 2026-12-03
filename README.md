<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/piettro-logo-dark.svg" />
    <img src="assets/brand/piettro-logo.svg" alt="Piettro" width="420" />
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/manuelbento19/piettro/actions/workflows/ci.yml">
    <img src="https://github.com/manuelbento19/piettro/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" />
  </a>
  <a href="https://github.com/manuelbento19/piettro/releases">
    <img src="https://img.shields.io/github/v/release/manuelbento19/piettro?display_name=tag" alt="Latest release" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="License" />
  </a>
</p>

Piettro is a local-first desktop canvas for running terminals and coding agents
next to the work they touch. A workspace points at a project folder; terminals,
agents, and notes live as nodes on its canvas. Connect agent sessions with edges
to control who can message whom. The same executable also ships a CLI that lets
a running session inspect and change its workspace over a local control channel.

## Features

- **Workspaces** — one canvas per project folder, with icons, colors, and a
  remembered viewport.
- **Canvas** — movable, resizable terminal, agent, and Markdown note nodes;
  connect, reverse, duplicate, and delete them.
- **Terminals and agents** — shell sessions or one of the supported coding-agent
  CLIs, with per-node appearance, presets, and roles.
- **Presets** — reusable agent launch settings available to every workspace.
- **Local control channel** — a Unix socket or Windows named pipe, guarded by a
  per-run token, so agents can inspect the canvas, edit notes, spawn nodes, and
  message connected peers.
- **Local-first storage** — canvas state, workspaces, and presets live in SQLite;
  no account or remote service is required.

> **Status:** Piettro is pre-1.0. Portals and Files are visible placeholders,
> and live PTY sessions are not restored after the app restarts.

## Install

### Prebuilt bundles

The release workflow produces bundles for macOS (Apple Silicon and Intel),
Linux, and Windows as draft GitHub releases. Once a release is published,
download the asset for your platform from
[GitHub Releases](https://github.com/manuelbento19/piettro/releases).

Builds are currently **not code-signed**:

- **macOS:** Gatekeeper may block the first launch. Use right-click → Open, or
  allow the app in System Settings → Privacy & Security.
- **Windows:** SmartScreen may warn on first launch. Use More info → Run anyway.
- **Linux:** install the WebKitGTK 4.1 runtime for your distribution and choose
  the AppImage, `.deb`, or `.rpm` asset when provided.

Until a release is published, build from source.

### Build from source

Requirements:

- Node.js 24
- pnpm 11 (the repo pins `pnpm@11.21.0` via `packageManager`)
- Rust stable with edition 2024 support
- [Tauri system prerequisites](https://tauri.app/start/prerequisites/) for your
  platform

On Debian/Ubuntu, the packages used by CI are:

```bash
sudo apt-get install -y build-essential curl file libayatana-appindicator3-dev \
  librsvg2-dev libssl-dev libwebkit2gtk-4.1-dev libxdo-dev patchelf wget
```

Then:

```bash
pnpm install
pnpm tauri dev     # run the desktop app in development
pnpm tauri build   # create a production bundle
```

Bundles are written under `src-tauri/target/release/bundle/`. Running `pnpm dev`
alone starts the frontend without Tauri; features that use native APIs will not
work there.

## Quick start

1. **Create a workspace.** From the sidebar, use **+** next to **Workspaces**.
   Pick a name, icon, color, and project folder. Terminals run in that folder.
2. **Open the workspace.** Click it in the sidebar or press `Cmd/Ctrl+K` and
   choose it from the command palette.
3. **Add a node.** On the canvas, use **Note** or **Terminal** in the toolbar,
   then click the canvas to place it. Right-click the empty canvas for the same
   actions.
4. **Configure a terminal or agent.** Choose **Shell (no agent)** for a plain
   shell, or one of the detected providers to start an agent. The **Preset**,
   **Role**, and **Appearance** tabs are optional.
5. **Connect nodes.** Drag from a node handle to another node. Only connected
   agent sessions can message each other. Right-click an edge to reverse or
   delete it.
6. **Work.** Shell nodes start in the workspace root. Agent nodes start with
   generated instructions and the `piettro` CLI on `PATH`, so the agent can
   inspect the canvas and coordinate with peers.
7. **Take notes.** Note nodes are Markdown documents stored on the canvas.

## Agents and providers

Piettro detects these CLIs on `PATH` and shows their installed state and version
in the sidebar:

| Provider ID | Binary | Notes |
| --- | --- | --- |
| `opencode` | `opencode` | [OpenCode](https://opencode.ai); consumes preset `model` and `agent` |
| `claude` | `claude` | Claude Code |
| `antigravity` | `agy` | Antigravity |
| `codex` | `codex` | Codex |

If a provider is installed while Piettro is running, restart the app or refresh
the Providers section.

**Presets** are reusable launch settings. Only OpenCode currently consumes
`model` and `agent`; other providers start with their defaults. **Roles** are
short instructions (Reviewer, Coder, Lead, Tester, or custom) written into the
workspace at `.piettro/agents/<slug>/` as `AGENTS.md` and `CLAUDE.md` (plus
`role.json` when a role is set). Agent sessions start in that directory so they
pick up the files; shell sessions start in the workspace root.

Agent commands come from this fixed provider allowlist. Piettro does not accept
arbitrary command strings for agent nodes.

## CLI

Piettro injects the control endpoint, token, and session ID into every terminal
it starts, and puts its own binary directory on `PATH`. The CLI is intended to
be run **inside a Piettro-spawned shell or agent session**:

| Variable | Purpose |
| --- | --- |
| `PIETTRO_CONTROL_ENDPOINT` | Local socket or named pipe address |
| `PIETTRO_CONTROL_TOKEN` | Per-run authentication token |
| `PIETTRO_SESSION_ID` | The current terminal session ID |

Running `piettro` from an unrelated shell requires setting the endpoint and
token yourself; the token is generated per app run and is not shown in the UI.

Control commands print pretty JSON to stdout; `help` and `version` print text.
Errors go to stderr and exit non-zero.

```bash
piettro <workspace-id> <command> [options]
```

| Command | Result |
| --- | --- |
| `help`, `version` | Show help or print the CLI version |
| `ping` | Check whether the control channel is reachable |
| `terminals` | List live PTY sessions |
| `nodes` | List canvas nodes, with `sessionId` when live |
| `spawn [--provider <name>] [--name <title>]` | Create a terminal or agent node and start its PTY |
| `edges` | List graph edges |
| `connect <source> <target>` | Create an edge between two nodes |
| `disconnect <edge-id>` | Delete an edge |
| `note list` | List notes |
| `note get <id>` | Read one note |
| `note set <id> <content>` | Replace a note's content |
| `note new [--title <title>] [--color <color>] [--content <content>]` | Create a note |
| `tell <node-or-session-id> <message> [--wait]` | Message a connected session; `--wait` waits for its reply |
| `inbox` | Read and drain this session's pending messages |
| `reply <message-id> <message>` | Reply to a pending `tell --wait` |

Examples:

```bash
piettro <workspace-id> nodes
piettro <workspace-id> spawn --provider opencode --name Reviewer
piettro <workspace-id> connect <source-node> <target-node>
piettro <workspace-id> tell <node-or-session-id> "Review the current diff" --wait
piettro <workspace-id> inbox
piettro <workspace-id> note new --title "Follow-up" --color amber --content "Check the edge cases."
```

`spawn` without `--provider` creates a shell node. Note colors are `slate`,
`amber`, `emerald`, `sky`, and `rose`. Messages only flow between agent sessions
that are connected by an edge.

## Data and logs

Piettro stores app state in the Tauri app-data directory:

| Platform | Directory |
| --- | --- |
| macOS | `~/Library/Application Support/com.manuelbento.piettro/` |
| Linux | `$XDG_DATA_HOME/com.manuelbento.piettro/`, or `~/.local/share/com.manuelbento.piettro/` if unset |
| Windows | `%APPDATA%\com.manuelbento.piettro\` |

- `piettro.db` — workspaces, canvas, presets, and settings.
- `piettro.log` — application log.
- `control.sock` — local control socket on Unix. Windows uses a named pipe.

Canvas state is persisted. PTY sessions are not: terminals and agents must be
restarted after the app exits. Agent roles also write generated files into the
workspace under `.piettro/agents/<slug>/`; add `.piettro/` to the project's
`.gitignore` if you do not want those files versioned.

To reset Piettro, quit it and rename or remove `piettro.db` (this deletes all
workspaces, canvases, presets, and settings). `piettro.log` can be deleted
safely at any time. Generated `.piettro/agents/` files in project folders are
left untouched.

## Development

```bash
pnpm install
pnpm tauri dev
```

Before opening a pull request, run:

```bash
pnpm format
pnpm typecheck
pnpm lint
pnpm test

cd src-tauri
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
RUST_TEST_THREADS=1 cargo test --workspace
```

Use `pnpm format:write` to fix frontend formatting. CI runs the Rust suite with
`RUST_TEST_THREADS=1`; use the same setting locally.

## Releases

Releases are built by GitHub Actions on `v*` tags, or manually through
`workflow_dispatch`, as **draft** GitHub releases. The matrix covers macOS
(Apple Silicon and Intel), Ubuntu 22.04, and Windows. Artifacts are not
code-signed.

Cut a release with:

```bash
pnpm release <patch|minor|major|x.y.z>
```

The script requires a clean `main` branch and a tag that does not already
exist. It bumps `package.json`, `tauri.conf.json`, every Cargo manifest, and
`Cargo.lock`, then commits, tags `vX.Y.Z`, and pushes. Use `--dry-run` to
preview and `--no-push` to leave the commit and tag local.

## Architecture

- `src/` — React frontend. The canvas store is the source of truth and is
  persisted to SQLite.
- `src-tauri/` — Tauri backend: workspace/canvas repositories, PTY management,
  provider detection, and the local control server.
- `src-tauri/crates/piettro-control/` — shared control protocol, client, and
  endpoint types.
- `src-tauri/crates/piettro-cli/` — CLI argument parsing and client entry point.

The control server only listens on a local Unix socket or Windows named pipe. It
requires a per-run token and validates the workspace ID on every request. The
backend keeps a derived graph cache for messaging; the frontend remains
authoritative. PTYs are bound to canvas nodes but are never persisted.

## Troubleshooting

- **A provider is not detected.** Install the CLI, make sure it is on `PATH`,
  then restart Piettro or refresh Providers. The sidebar shows the expected
  binary and install hint.
- **`PIETTRO_CONTROL_ENDPOINT` is not set.** Run the CLI from a shell or agent
  session started by Piettro. An unrelated shell does not have the endpoint or
  token.
- **The app is blocked on macOS or Windows.** Builds are unsigned; use the
  Gatekeeper/SmartScreen bypass described in Install.
- **Port 1420 is already in use.** Stop the other Vite dev server before running
  `pnpm tauri dev`.
- **Linux cannot start the WebView.** Install the WebKitGTK 4.1 runtime and the
  Tauri prerequisites for your distribution.
- **Something else.** Check `piettro.log` in the app-data directory. Remove
  tokens or other sensitive values before sharing logs in an issue.

## Contributing

Issues and pull requests are welcome. Keep changes focused, include tests where
practical, and run the checks above before submitting. `src/components/ui/` is
vendored shadcn/ui boilerplate; prefer composing those primitives instead of
editing them.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
