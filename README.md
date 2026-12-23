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
<p align="center">
  <img src="assets/screenshots/canvas.png" alt="Piettro canvas with agent terminals, notes, and connected sessions" width="1000" />
</p>

Piettro is a local-first desktop canvas for terminals, coding agents, and notes.
Each workspace points at a project folder; connect agent sessions with edges to
control messaging, use **Terminals**/**Notes** to browse them, and open
**Repository** to review and commit changes to the project folder. A bundled CLI
lets sessions inspect and change the workspace over a local control channel.

> **Status:** v1.0. Portals and Files are placeholders. PTY sessions keep
> running when you switch workspaces or browse Terminals/Notes, but are not
> restored after quitting and reopening the app.

## Features

- **Workspaces** — one canvas per project folder, with icons, colors, a remembered viewport, and `⌘K` search.
- **Share workspaces** — export a workspace as a single portable `.piettro` file and import it on another machine.
- **Canvas** — terminal, agent, browser, and Markdown note nodes; connect, resize, duplicate, and delete.
- **Browser preview** — a URL bar and iframe to preview local and external web apps. Back, forward, reload, and open externally; `http(s)` previews are routed through a local proxy that strips frame-blocking headers.
- **Terminals and agents** — shells or detected providers with start/stop/restart, presets, roles, and appearance. Sessions keep running while you switch workspaces or pages.
- **Notes** — Markdown notes with autosave.
- **Repository** — initialize Git in a workspace folder, review staged, modified, and untracked files, inspect diffs, stage/unstage, commit, switch or create local branches, and fetch/pull/push (fast-forward pull). Uses your system `git`; refreshes manually, when the window gains focus, or after actions. Available as a canvas widget next to Prompts and on the dedicated Repository page.
- **Local control and storage** — token-guarded socket or pipe, CLI access, and SQLite persistence.

## Install

Download a bundle from [GitHub Releases](https://github.com/manuelbento19/piettro/releases), or build from source. Builds are unsigned: on macOS, open **System Settings → Privacy & Security → Open Anyway** (or use the installer below); on Windows, use **More info → Run anyway**; Linux needs WebKitGTK 4.1 and the AppImage, `.deb`, or `.rpm` asset. Once installed, Piettro can update itself from **Settings → About** on macOS, Windows, and Linux AppImage. `.deb` and `.rpm` installs do not auto-update; download new packages manually.

### macOS installer

The script downloads the latest universal DMG with `curl`, verifies its SHA-256 checksum, installs `piettro.app` to `/Applications`, and removes the quarantine flag:

```bash
curl -fsSL https://raw.githubusercontent.com/manuelbento19/piettro/main/scripts/install-macos.sh -o /tmp/piettro-install.sh
less /tmp/piettro-install.sh
bash /tmp/piettro-install.sh
```

Use `--version 1.0.0` to install a specific release, or set `PIETTRO_INSTALL_DIR` to change the install location.

Building requires Node.js 24, pnpm 11, Rust stable (edition 2024), and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your platform.

```bash
pnpm install
pnpm tauri dev     # desktop app in development
pnpm tauri build   # production bundle
```

Bundles land in `src-tauri/target/release/bundle/`. `pnpm dev` starts only the frontend, so native features will not work.

## Quick start

1. **Create a workspace** — **+** next to **Workspaces**; pick a name, icon, color, and folder.
2. **Add a node** — choose **Note**, **Terminal**, or **Browser** in the canvas toolbar, then click to place it.
3. **Configure** — pick **Shell (no agent)** or a detected provider; Preset, Role, and Appearance are optional.
4. **Connect** — drag between node handles. Only connected agent sessions can message each other.
5. **Work** — shells start in the workspace root; agents get generated instructions and the `piettro` CLI on `PATH`.
6. **Browse** — **Terminals** and **Notes** list sessions and notes; **Open** returns to the canvas without stopping running sessions. Notes autosave.
7. **Commit** — **Repository** shows the active workspace's Git status; stage files, inspect diffs, commit, manage local branches, and fetch, pull (fast-forward only), or push.

## Sharing workspaces

Export a workspace from its sidebar menu (**Export workspace…**) or the command palette. Piettro writes a single `<slug>-<short-id>.piettro` JSON file with the workspace metadata, the canvas nodes and edges, and only the presets and prompts its nodes reference.

To import, choose **Import workspace…** next to **Workspaces** (or in the command palette), pick the `.piettro` file, review what it contains, and select a project folder on this machine. The import always creates a new workspace with fresh IDs, remaps edges and node references, and reuses any identical presets or prompts already in your vault. Live terminal sessions are not included.

## Agents and providers

Piettro detects these CLIs on `PATH` and shows their status in the sidebar:

| Provider | Binary | Notes |
| --- | --- | --- |
| `opencode` | `opencode` | [OpenCode](https://opencode.ai); uses preset `model` and `agent` |
| `claude` | `claude` | Claude Code |
| `antigravity` | `agy` | Antigravity |
| `codex` | `codex` | Codex |
| `copilot` | `copilot` | [Muse](https://github.com/github/copilot-cli); uses preset `model` and `agent`; sign in once with `copilot login` |

Restart Piettro or refresh Providers after installing a CLI. Commands come from a fixed allowlist; arbitrary commands are not accepted. **Presets** are reusable launch settings (only OpenCode and Copilot consume `model` and `agent`). **Roles** are short instructions written to `.piettro/agents/<slug>/` as `AGENTS.md` and `CLAUDE.md`.

## CLI

Piettro injects `PIETTRO_CONTROL_ENDPOINT`, `PIETTRO_CONTROL_TOKEN`, and `PIETTRO_SESSION_ID` into every terminal, and puts its binary directory on `PATH`. Run the CLI inside a Piettro-spawned session: `piettro <workspace-id> <command> [options]`.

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
piettro <workspace-id> tell <node-or-session-id> "Review the diff" --wait
```

`spawn` without `--provider` creates a shell. Messages only flow between connected agent sessions. Run `piettro help` for full options.

## Data and logs

State lives in `com.manuelbento.piettro` under the Tauri app-data directory: `piettro.db` (workspaces, canvas, presets, settings), `piettro.log`, and `control.sock` (Unix; Windows uses a named pipe). Canvas state persists. Live PTYs are held in memory and survive switching workspaces and browsing pages, but not quitting the app. Agent roles write `.piettro/agents/` into the project, so add `.piettro/` to `.gitignore` if needed. Remove `piettro.db` to reset.

## Development

```bash
pnpm install
pnpm tauri dev
```

Before a pull request, run `pnpm format && pnpm typecheck && pnpm lint && pnpm test`; from `src-tauri/`, run `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, and `RUST_TEST_THREADS=1 cargo test --workspace`.

Releases are built by GitHub Actions on `v*` tags as unsigned drafts for macOS (universal), Ubuntu 22.04, and Windows. Cut one with `pnpm release <version>`; use `--dry-run` or `--no-push` as needed. The `prod` environment needs `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets (the updater public key lives in `src-tauri/tauri.conf.json`) to sign update artifacts and publish `latest.json`. Compose vendored shadcn/ui primitives from `src/components/ui/` instead of editing them.

## License

Apache-2.0. See [LICENSE](LICENSE).
