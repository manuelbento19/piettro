<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/piettro-logo-dark.svg" />
    <img src="assets/brand/piettro-logo.svg" alt="Piettro" width="420" />
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/manuelbento19/piettro/actions/workflows/ci.yml"><img src="https://github.com/manuelbento19/piettro/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="https://github.com/manuelbento19/piettro/releases"><img src="https://img.shields.io/github/v/release/manuelbento19/piettro?display_name=tag" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" alt="License" /></a>
</p>

Piettro is a local-first desktop canvas for terminals, coding agents, and notes.
Workspaces point at project folders; connect agent sessions with edges to control
messaging, and use **Terminals**/**Notes** to browse them. A bundled CLI lets
sessions inspect and change the workspace over a local control channel.

> **Status:** pre-1.0. Portals and Files are placeholders; PTY sessions are not
> restored after a restart.

## Features

- **Workspaces** — one canvas per project folder, with icons, colors, and a remembered viewport.
- **Canvas** — terminal, agent, and Markdown note nodes; connect, reverse, duplicate, and delete.
- **Terminals and notes** — list views for both, plus a focused note editor with autosave. Shells and agents support appearance, presets, and roles.
- **Local control and storage** — a token-guarded socket lets agents inspect the canvas, edit notes, spawn nodes, and message peers. Everything is stored in SQLite.

## Install

Download a bundle for your platform from [GitHub Releases](https://github.com/manuelbento19/piettro/releases), or build from source. Builds are unsigned: macOS uses right-click → Open; Windows uses More info → Run anyway; Linux needs WebKitGTK 4.1 and the AppImage, `.deb`, or `.rpm` asset.

Building requires Node.js 24, pnpm 11, Rust stable (edition 2024), and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform.

```bash
pnpm install
pnpm tauri dev     # desktop app in development
pnpm tauri build   # production bundle
```

Bundles land in `src-tauri/target/release/bundle/`. `pnpm dev` starts the frontend without Tauri, so native features will not work there.

## Quick start

1. **Create a workspace** — **+** next to **Workspaces**; pick a name, icon, color, and folder.
2. **Add a node** — choose **Note** or **Terminal** in the canvas toolbar, then click to place it.
3. **Configure** — pick **Shell (no agent)** or a detected provider; Preset, Role, and Appearance are optional.
4. **Connect** — drag between node handles. Only connected agent sessions can message each other.
5. **Work** — shells start in the workspace root; agents get generated instructions and the `piettro` CLI on `PATH`.
6. **Browse** — **Terminals** and **Notes** list sessions and notes; **Open** returns to the canvas. Notes autosave.

## Agents and providers

Piettro detects these CLIs on `PATH` and shows their status in the sidebar:

| Provider | Binary | Notes |
| --- | --- | --- |
| `opencode` | `opencode` | [OpenCode](https://opencode.ai); uses preset `model` and `agent` |
| `claude` | `claude` | Claude Code |
| `antigravity` | `agy` | Antigravity |
| `codex` | `codex` | Codex |

Restart Piettro or refresh Providers after installing a CLI. Commands come from this fixed allowlist; arbitrary commands are not accepted. **Presets** are reusable launch settings (only OpenCode consumes `model` and `agent`). **Roles** are short instructions written to `.piettro/agents/<slug>/` as `AGENTS.md` and `CLAUDE.md`, plus `role.json` when a role is set.

## CLI

Piettro injects `PIETTRO_CONTROL_ENDPOINT`, `PIETTRO_CONTROL_TOKEN`, and `PIETTRO_SESSION_ID` into every terminal, and puts its binary directory on `PATH`. Run the CLI inside a Piettro-spawned shell or agent session. Usage: `piettro <workspace-id> <command> [options]`.

| Command | Result |
| --- | --- |
| `help`, `version` | Help or version |
| `ping`, `terminals`, `nodes`, `edges` | Inspect the control channel and canvas |
| `spawn [--provider <p>] [--name <n>]` | Create a terminal/agent node and start its PTY |
| `connect <source> <target>`, `disconnect <edge-id>` | Manage edges |
| `note list`, `note get <id>`, `note set <id> <content>` | Read and write notes |
| `note new [--title <t>] [--color <c>] [--content <c>]` | Create a note |
| `tell <id> <message> [--wait]`, `inbox`, `reply <id> <message>` | Message connected sessions |

```bash
piettro <workspace-id> spawn --provider opencode --name Reviewer
piettro <workspace-id> connect <source-node> <target-node>
piettro <workspace-id> tell <node-or-session-id> "Review the diff" --wait
piettro <workspace-id> note new --title "Follow-up" --color amber --content "Check edge cases."
```

`spawn` without `--provider` creates a shell. Note colors are `slate`, `amber`, `emerald`, `sky`, and `rose`. Messages only flow between connected agent sessions. Run `piettro help` for full options.

## Data and logs

State lives in `com.manuelbento.piettro` under the Tauri app-data directory (macOS `~/Library/Application Support/`, Linux `$XDG_DATA_HOME` or `~/.local/share/`, Windows `%APPDATA%`): `piettro.db` (workspaces, canvas, presets, settings), `piettro.log` (application log), and `control.sock` (Unix control socket; Windows uses a named pipe).

Canvas state persists; PTYs do not. Agent roles write `.piettro/agents/` into the project, so add `.piettro/` to `.gitignore` if needed. Reset by removing `piettro.db`; `piettro.log` can be deleted safely.

## Development

```bash
pnpm install
pnpm tauri dev
```

Before a pull request, run `pnpm format && pnpm typecheck && pnpm lint && pnpm test`, then from `src-tauri/` run `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, and `RUST_TEST_THREADS=1 cargo test --workspace`. Use `pnpm format:write` to fix frontend formatting.

Releases are built by GitHub Actions on `v*` tags (or `workflow_dispatch`) as unsigned drafts for macOS (arm64/x64), Ubuntu 22.04, and Windows. Cut one with `pnpm release <version>`; it requires a clean `main` branch and a new tag, bumps the version files, then commits, tags, and pushes. Use `--dry-run` or `--no-push` as needed.

Keep changes focused, add tests where practical, and compose vendored shadcn/ui primitives from `src/components/ui/` instead of editing them.

## Architecture

- `src/` — React frontend; the canvas store is persisted to SQLite.
- `src-tauri/` — backend: repositories, PTYs, provider detection, and the control server.
- `src-tauri/crates/piettro-control/` — control protocol and endpoint types.
- `src-tauri/crates/piettro-cli/` — CLI parsing and client entry point.

The control server listens only on a local socket or named pipe, requires a per-run token, and validates the workspace ID. The frontend is authoritative; the backend keeps a graph cache for messaging. PTYs bind to nodes but are never persisted.

## Troubleshooting

- **Provider not detected** — install the CLI, ensure it is on `PATH`, then restart or refresh Providers.
- **Control endpoint missing** — run the CLI from a Piettro-spawned session; the token is per-run.
- **Unsigned build blocked** — on macOS right-click → Open; on Windows use More info → Run anyway.
- **Linux WebView fails** — install WebKitGTK 4.1 and the Tauri prerequisites.
- **Anything else** — check `piettro.log` and remove tokens before sharing it.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE).
