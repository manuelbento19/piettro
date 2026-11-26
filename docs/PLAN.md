# Piettro — Rewrite Plan

> **Status:** MVP enxuto
> **Atualizado:** 2026-11-26
> **Implementado:** F0, F1 e F2
> **Adiado:** F3-F6
> **Smoke:** canal validado headless; validação visual pendente

## Objetivo

Substituir a arquitetura anterior por um canal de controlo local, simples e
auditável, que permita a um agente externo observar e criar nós no canvas de um
workspace específico.

O MVP usa a store do frontend como fonte da verdade e mantém o SQLite apenas
como camada de persistência. O backend não conhece a topologia do canvas: ele
pede um snapshot ao frontend e valida a resposta.

## Escopo do MVP

- canal local `piettro-control`, com Unix socket em `$APP_DATA/control.sock`;
- token por execução, nunca persistido e nunca escrito nos logs;
- CLI de trabalho `piettro` com `ping`, `nodes` e `spawn`;
- workspace id explícito em todos os comandos que usam o canal;
- eventos de snapshot e criação de terminal no frontend;
- associação entre `node_id` do canvas e sessão PTY viva;
- env nas sessões: endpoint, token e caminho do CLI;
- UI mostra e copia o workspace id;
- limites simples de payload, sessões e timeout de canvas;
- CI em um único sistema operativo.

## Não é objetivo deste MVP

- `connect`, `disconnect`, mensagens, inbox, replies ou notas persistidas;
- inferência do workspace ativo a partir do frontend;
- lógica de edges no backend;
- capabilities dinâmicas ou terminais fantasma;
- ACL/named pipe no Windows;
- empacotamento do CLI como external binary;
- redaction configurável de segredos nos logs;
- matriz multiplataforma de CI.

## Decisões centrais

1. **Store única por workspace.** `useCanvasStore` é a fonte autoritativa de
   nodes, edges, viewport e estado de seleção. SQLite persiste os mesmos dados.
2. **Backend sem topologia.** O servidor de controlo não duplica o grafo; pede
   `control:snapshot` e trabalha sobre a resposta do frontend.
3. **Workspace explícito.** Cada pedido carrega `workspaceId`. O frontend
   compara com o workspace aberto e responde `workspace_mismatch` quando não
   corresponde.
4. **Token curto.** O token nasce com o processo, é publicado só por env e é
   comparado em tempo constante. Nada é gravado em disco.
5. **Sessões ligadas nós.** O backend guarda apenas `node_id -> sessão`. O
   `sessionId` não é persistido no canvas nem no SQLite.
6. **CLI separado.** O binário `piettro` mantém stdout, stderr e exit codes
   convencionais. Neste MVP ele não é empacotado como sidecar.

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
| `piettro <workspace-id> nodes` | `Node[]` com `sessionId` quando a sessão está viva |
| `piettro <workspace-id> spawn [--provider <name>] [--name <title>]` | `{ nodeId, sessionId }` |

O workspace id é sempre o primeiro argumento. O comando `nodes` devolve o
snapshot filtrado pelo frontend; o comando `spawn` cria um nó no canvas e inicia
a PTY no backend antes de responder.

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
`invalid_input`, `workspace_mismatch`, `no_workspace`, `timeout`,
`limit_exceeded`, `internal`.

## Ambiente das sessões

| Variável | Finalidade |
| --- | --- |
| `PIETTRO_CONTROL_ENDPOINT` | Endereço opaco do socket local |
| `PIETTRO_CONTROL_TOKEN` | Token de curta duração para o CLI |
| `PIETTRO_CLI` | Caminho do binário `piettro` |

O frontend não recebe o token. O workspace id é mostrado na UI para que o
utilizador ou o agente saiba qual valor passar ao CLI.

Em release, o CLI é distribuído ao lado do binário da aplicação. A variável
`PIETTRO_CLI` pode sobrepor esse caminho sem exigir `externalBin`.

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
- [x] Remoção de connect/disconnect, mensagens, notas e capabilities.
- [x] Remoção de opener, sidecar e matriz multiplataforma de CI.
- [x] Smoke headless do canal com duas sessões PTY e workspace explícito.
- [ ] Smoke manual com dois agentes no mesmo workspace.
- [x] QA de release sem external binary, com CLI ao lado do binário da app.

## Fase posterior

- F3: grafo no backend com reconciliação e editor de arestas.
- F4: sync de notas e attached nodes.
- F5: mensageria entre sessões com inbox e reply.
- F6: hardening multiplataforma, incluindo named pipe no Windows.
- F7: QA multiplataforma e distribuição.

## Verificação

```bash
cd src-tauri
cargo fmt --all
cargo clippy --offline --workspace --all-targets -- -D warnings
cargo test --offline --workspace
cd ..
pnpm typecheck
pnpm lint
pnpm test
CI=1 pnpm tauri build --debug --no-bundle --ci
```
