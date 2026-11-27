# Piettro — Rewrite Plan

> **Status:** MVP enxuto + F3 + F4 + F5
> **Atualizado:** 2026-11-27
> **Implementado:** F0-F5 (grafo, notas via CLI e mensageria entre sessões)
> **Adiado:** F6-F7
> **Smoke:** canal, grafo, notas e mensageria validados headless; validação visual pendente

## Objetivo

Substituir a arquitetura anterior por um canal de controlo local, simples e
auditável, que permita a um agente externo observar e criar nós e arestas no
canvas de um workspace específico, editar notas e coordenar agentes por
mensagens.

O frontend continua a ser a fonte da verdade para canvas e notas; o SQLite é a
camada de persistência. O backend pede snapshots ao frontend e mantém uma cache
derivada do grafo para observação, reconciliação e gates de mensageria; essa
cache não é autoritativa.

## Escopo do MVP

- canal local `piettro-control`, com Unix socket em `$APP_DATA/control.sock`;
- token por execução, nunca persistido e nunca escrito nos logs;
- CLI de trabalho `piettro` com `ping`, `terminals`, `nodes`, `spawn`, `edges`,
  `connect`, `disconnect`, `note`, `tell`, `inbox` e `reply`;
- workspace id explícito em todos os comandos que usam o canal;
- eventos de snapshot, criação de terminal, arestas e notas no frontend;
- associação entre `node_id` do canvas e sessão PTY viva;
- env nas sessões: endpoint, token, caminho do CLI e `PIETTRO_SESSION_ID`;
- brief de capacidades escrito em `AGENTS.md` e `CLAUDE.md` das sessões de agente;
- mensageria com `tell`, `inbox`, `reply`, `--wait` e gate por aresta;
- UI mostra e copia o workspace id;
- limites simples de payload, sessões, mensagens, notas e timeout de canvas;
- CI em um único sistema operativo.

## Não é objetivo deste MVP

- inferência do workspace ativo a partir do frontend;
- autoridade da topologia no backend; a cache de arestas é derivada;
- capabilities dinâmicas ou terminais fantasma;
- ACL/named pipe no Windows;
- empacotamento do CLI como external binary;
- redaction configurável de segredos nos logs;
- matriz multiplataforma de CI.

## Decisões centrais

1. **Store única por workspace.** `useCanvasStore` é a fonte autoritativa de
   nodes, edges, viewport e estado de seleção. SQLite persiste os mesmos dados.
2. **Grafo derivado no backend.** O servidor de controlo pede
   `control:snapshot`, valida as arestas devolvidas e guarda uma cache
   reconciliada por workspace. Mutações continuam a acontecer no frontend.
3. **Workspace explícito.** Cada pedido carrega `workspaceId`. O frontend
   compara com o workspace aberto e responde `workspace_mismatch` quando não
   corresponde.
4. **Token curto.** O token nasce com o processo, é publicado só por env e é
   comparado em tempo constante. Nada é gravado em disco.
5. **Sessões ligadas nós.** O backend guarda apenas `node_id -> sessão`. O
   `sessionId` não é persistido no canvas nem no SQLite.
6. **CLI separado.** O binário `piettro` mantém stdout, stderr e exit codes
   convencionais. Neste MVP ele não é empacotado como sidecar.
7. **Arestas validadas em ambos os lados.** `createControlEdge` aplica as regras
   da canvas antes de persistir; o backend valida id, extremos, self loops e
   duplicados ao reconciliar o snapshot.
8. **Notas mediadas pelo frontend.** `note list|get|set|new` gera um evento
   `control:note`; a canvas aplica a mutação, persiste e só depois responde.
9. **Mensageria por sessão viva.** `tell`, `inbox` e `reply` usam
   `PIETTRO_SESSION_ID`, exigem uma aresta entre os nós das sessões e mantêm
   mailboxes em memória por processo.

## Arquitetura

```text
agente / terminal
  |
  | piettro <workspace-id> <command>
  v
piettro-cli  -- Unix socket + token -->  piettro-control (Rust)
                                           |
                                            | tauri emit("control:snapshot")
                                            | tauri emit("control:create-terminal")
                                            | tauri emit("control:create-edge")
                                            | tauri emit("control:delete-edge")
                                            | tauri emit("control:note")
                                            v
                                      ControlBridge (React)
                                           |
                                           v
                                      useCanvasStore + SQLite
```

O servidor de controlo também é dono do `TerminalManager`. Quando o frontend
confirma a criação de um nó com `autoStart`, o backend inicia a PTY e devolve
`sessionId` junto com o `nodeId`.

## Contrato do CLI

Forma geral:

```text
piettro <workspace-id> <command> [options]
```

Comandos:

| Comando | Resultado |
| --- | --- |
| `piettro help` | Ajuda e uso geral |
| `piettro version` | Versão do CLI |
| `piettro <workspace-id> ping` | `{ app, version }` |
| `piettro <workspace-id> terminals` | Sessões PTY vivas com `id` e `nodeId` |
| `piettro <workspace-id> nodes` | `Node[]` com `sessionId` quando a sessão está viva |
| `piettro <workspace-id> spawn [--provider <name>] [--name <title>]` | `{ nodeId, sessionId }` |
| `piettro <workspace-id> edges` | Arestas reconciliadas do grafo |
| `piettro <workspace-id> connect <source> <target>` | `{ edgeId }` |
| `piettro <workspace-id> disconnect <edge-id>` | `{ edgeId }` |
| `piettro <workspace-id> note list` | `Note[]` |
| `piettro <workspace-id> note get <id>` | Nota encontrada |
| `piettro <workspace-id> note set <id> <content>` | Nota atualizada |
| `piettro <workspace-id> note new [--title <title>] [--color <color>] [--content <content>]` | Nota criada |
| `piettro <workspace-id> tell <id> <message> [--wait]` | Mensagem enviada ou reply recebido |
| `piettro <workspace-id> inbox` | Mensagens pendentes da sessão |
| `piettro <workspace-id> reply <message-id> <message>` | Reply enviado |

Para comandos do canal, o workspace id é o primeiro argumento; `help` e
`version` não o exigem. O comando `nodes` devolve o snapshot filtrado pelo
frontend; o comando `spawn` cria um nó no canvas e inicia a PTY no backend antes
de responder.

## Protocolo

Pedido:

```json
{
  "token": "...",
  "id": "req-1",
  "workspaceId": "ws-1",
  "command": "list_nodes",
  "params": {}
}
```

Resposta de sucesso:

```json
{
  "id": "req-1",
  "ok": true,
  "result": {},
  "error": null
}
```

Resposta de erro:

```json
{
  "id": "req-1",
  "ok": false,
  "result": null,
  "error": { "code": "workspace_mismatch", "message": "..." }
}
```

Códigos de erro do MVP: `bad_request`, `payload_too_large`, `unauthorized`,
`invalid_input`, `workspace_mismatch`, `no_workspace`, `session_not_found`,
`not_connected`, `transport_error`, `timeout`, `limit_exceeded`, `internal`.

## Ambiente das sessões

| Variável | Finalidade |
| --- | --- |
| `PIETTRO_CONTROL_ENDPOINT` | Endereço opaco do socket local |
| `PIETTRO_CONTROL_TOKEN` | Token de curta duração para o CLI |
| `PIETTRO_CLI` | Caminho do binário `piettro` |
| `PIETTRO_SESSION_ID` | Id da sessão PTY usado por `tell`, `inbox` e `reply` |
| `PIETTRO_WORKSPACE_ID` | Workspace da sessão, passado explicitamente ao CLI |

O frontend não recebe o token. O workspace id é mostrado na UI para que o
utilizador ou o agente saiba qual valor passar ao CLI.

O CLI é compilado como membro do workspace e localizado em `target/debug`,
`target/release` ou ao lado do executável da aplicação. A variável `PIETTRO_CLI`
pode sobrepor esse caminho; não há `externalBin`.

## Segurança

- socket criado com permissão `0600`;
- endpoint removido no shutdown;
- token gerado por `Uuid`, mantido em memória e comparado em tempo constante;
- pedidos limitados a `MAX_REQUEST_BYTES`;
- spawn limitado a `MAX_SESSIONS`;
- nó criado só depois de o frontend confirmar o workspace;
- argumentos de spawn limitados a provider e nome;
- logs sem segredos e com ficheiro `0600`.

## Estado atual

- [x] Extrair `piettro-control` e criar o binário `piettro`.
- [x] Servidor de controlo local com token e shutdown limpo.
- [x] Ponte React para snapshot e criação de terminal.
- [x] `ping`, `nodes` e `spawn` com workspace id explícito.
- [x] Validação de workspace no frontend e no backend.
- [x] Spawn com PTY iniciada no backend e `sessionId` determinístico.
- [x] Anexação da UI a sessões existentes pelo `node_id`.
- [x] Persistência do spawn fora da rota do canvas.
- [x] Remoção do reap ao abrir o canvas.
- [x] Remoção de opener, sidecar e matriz multiplataforma de CI.
- [x] Smoke headless do canal com duas sessões PTY e workspace explícito.
- [x] Cache derivada do grafo com reconciliação por snapshot.
- [x] `edges`, `connect` e `disconnect` no CLI e no canal de controlo.
- [x] Editor de arestas na canvas com apagar e inverter.
- [x] Smoke headless do grafo com criação, listagem e remoção de aresta.
- [x] Notas via CLI com `list`, `get`, `set` e `new` mediadas pela canvas.
- [x] `PIETTRO_SESSION_ID` e brief de capacidades injetado em sessões de agente.
- [x] Mensageria com `tell`, `inbox`, `reply`, `--wait` e gate por aresta.
- [x] Smoke headless de notas e mensageria entre duas sessões conectadas.
- [ ] Smoke manual com dois agentes no mesmo workspace.
- [x] QA de release sem external binary, com CLI ao lado do binário da app.

## Fase posterior

- F6: hardening multiplataforma, incluindo named pipe no Windows.
- F7: QA multiplataforma e distribuição.

## Verificação

```bash
cd src-tauri
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
RUST_TEST_THREADS=1 cargo test --workspace
cd ..
pnpm typecheck
pnpm lint
pnpm test
pnpm tauri build --no-bundle
```
