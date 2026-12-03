# Piettro

Piettro is a Tauri + React desktop app for managing workspaces, terminals, and
agents on a canvas. A single executable runs both the desktop UI and a CLI, so
external agents can inspect and change a workspace through a local control
channel.

## Requirements

- Node.js 24 and pnpm 11
- Rust (edition 2024)
- Tauri system dependencies for your platform

## Development

```bash
pnpm install
pnpm tauri dev
```

## One executable, two modes

```bash
./piettro                      # open the desktop app
./piettro --gui                # force the desktop app
./piettro <workspace-id> nodes # run a CLI command
```

The CLI talks to the running desktop app over a local Unix socket. When the app
is not running, commands that need the channel exit with an error.

## CLI

```bash
piettro <workspace-id> <command> [options]
```

| Command | Result |
| --- | --- |
| `ping` | Check the control channel |
| `terminals` | Live PTY sessions |
| `nodes` | Canvas nodes (with `sessionId` when live) |
| `spawn [--provider <name>] [--name <title>]` | Create a terminal node and start its PTY |
| `edges` | Graph edges |
| `connect <source> <target>` | Create an edge |
| `disconnect <edge-id>` | Remove an edge |
| `note list\|get\|set\|new` | Read and edit notes |
| `tell <id> <message> [--wait]` | Message a connected session |
| `inbox` | Read pending messages |
| `reply <message-id> <message>` | Reply to a message |

Environment variables used by spawned sessions: `PIETTRO_CONTROL_ENDPOINT`,
`PIETTRO_CONTROL_TOKEN`, `PIETTRO_CLI`, `PIETTRO_SESSION_ID`,
`PIETTRO_WORKSPACE_ID`.

## Build and tests

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm tauri build

cd src-tauri
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

## Architecture

The frontend canvas store is the source of truth; SQLite persists it. The
backend serves a local control channel (Unix socket + per-run token) and keeps a
derived, non-authoritative graph cache. PTY sessions are bound to canvas nodes
and are never persisted.
