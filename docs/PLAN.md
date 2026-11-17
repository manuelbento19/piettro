# Piettro — Plano de Implementação

> **Status:** Aprovado em 2026-11-16  
> **Foco atual:** F3 — `connect` + `disconnect` (com pendências de validação F1/F2)  
> **Referência:** `/Users/manuelbento/Projects/Hobby/piettro` (read-only)  
> **Produto:** este repositório

## 1. Contexto

`~/Projects/Hobby/piettro` é a referência comportamental. O rewrite em
`~/Projects/Hobby/opensource/piettro` é o produto novo: deve alcançar paridade
funcional onde faz sentido, mas pode e deve divergir para corrigir fraquezas de
arquitetura, segurança, estado e distribuição.

O trabalho é incremental. Cada fatia entrega backend, frontend, testes, smoke
manual e documentação, mantendo a aplicação executável ao fim de cada etapa.

## 2. Objetivo

Concluir o baseline do Piettro com:

- paridade funcional M8 do control channel;
- canvas e notes com uma única fonte de estado;
- control channel real em macOS, Windows e Linux;
- CLI `piettro` dedicada e empacotada;
- segurança, limites e shutdown equivalentes ou melhores que a referência;
- CI, documentação e release reproduzíveis.

## 3. Não-objetivos do baseline

- M9 completo (`neighbors`, multi-hop, binding explícito de sessão).
- Rede, colaboração remota ou sincronização entre máquinas.
- Execução arbitrária de binários a partir do canvas ou do control channel.
- Persistência de credenciais, tokens ou estado runtime de sessões.

## 4. Decisões fechadas

| Tema | Decisão |
| --- | --- |
| Construção | Fatias verticais |
| Referência | Oráculo de comportamento, não template |
| Plataformas | macOS, Windows e Linux no primeiro release |
| Notes | Baseline oficial |
| Estado do canvas | Store compartilhado no frontend |
| CLI | Sidecar `piettro` dedicado |
| Windows | Named pipe |
| Transporte | Abstração local; Unix socket e named pipe |
| Vínculo sessão/nó | Backend, via `node_id`; sem `sessionId` persistido |
| Estado para control | Snapshot atual da store do frontend |

As decisões técnicas estão detalhadas em [`DECISIONS.md`](./DECISIONS.md).

## 5. Arquitetura alvo

### 5.1 Backend

- Extrair a crate partilhada `piettro-control` com protocolo, cliente e
  transporte local.
- Criar o sidecar `piettro-cli` como binário próprio.
- Manter o servidor e a bridge do canvas em `src-tauri/src/control/`.
- Adicionar `TerminalManager::find_by_node(node_id)`.
- Manter o control server no estado da aplicação e encerrá-lo no `Exit`.
- Não persistir `sessionId` no canvas.

### 5.2 Frontend

- `useCanvasStore` é a fonte única por workspace.
- `CanvasBoard` passa a aplicar alterações à store, em vez de manter cópia
  autoritária em `useNodesState`/`useEdgesState`.
- `ControlBridge` vive no `AppShell`, não em `CanvasView`.
- `CanvasPage`, `NotesPage` e `NoteDetailPage` leem a mesma store.
- O workspace ativo é anunciado ao backend pelo shell.

### 5.3 CLI

- Binário `piettro` com stdout, stderr e exit codes normais.
- Descoberta por `PIETTRO_CLI` e `PATH`.
- Empacotado como sidecar/external binary do Tauri.
- Sem re-entry do binário GUI da aplicação.

### 5.4 Transporte

- Endpoint transport-agnóstico em `PIETTRO_CONTROL_ENDPOINT`.
- macOS/Linux: Unix domain socket em diretório privado da aplicação.
- Windows: named pipe `\\.\pipe\piettro-<run>` com ACL restrita.
- Implementação inicial com `interprocess::local_socket`, atrás de uma seam
  pequena para permitir substituição.
- Token por execução, comparado em tempo constante.
- Unix socket com permissão `0600`.
- Remoção de socket/pipe residual no arranque e no shutdown.

### 5.5 Invariantes

1. A store do frontend é a fonte da verdade do canvas em execução.
2. O SQLite é a cópia durável, não a fonte de estado para control.
3. Sessões vivas são estado runtime do backend.
4. `sessionId` nunca é gravado no canvas.
5. Toda mutação de canvas vinda do control passa pela bridge do frontend.
6. Notes e canvas não podem manter cópias divergentes.
7. Toda resposta de control tem `requestId`, sucesso/erro e timeout.
8. Nenhum comando aceita executável arbitrário.

## 6. Contrato do control channel

### 6.1 Wire format

- Uma requisição por linha, JSON com terminador `\n`.
- Requisição:

```json
{
  "token": "<per-run-token>",
  "id": "<client-request-id>",
  "command": "<snake_case>",
  "params": {}
}
```

- Resposta:

```json
{
  "id": "<client-request-id>",
  "ok": true,
  "result": {}
}
```

- Erro:

```json
{
  "id": "<client-request-id>",
  "ok": false,
  "error": {
    "code": "invalid_input",
    "message": "..."
  }
}
```

- Linhas malformadas recebem `bad_request`; respostas tardias de pedidos
  expirados são descartadas.

### 6.2 Comandos

| CLI | Comando | Resultado |
| --- | --- | --- |
| `piettro ping` | `ping` | `{ app, version }` |
| `piettro terminals` | `list_terminals` | `SessionInfo[]` |
| `piettro nodes` | `list_nodes` | `Node[]` com `sessionId` quando viva |
| `piettro spawn [opções]` | `create_terminal` | `{ nodeId, sessionId? }` |
| `piettro connect <source> <target>` | `connect` | `{ source, target }` |
| `piettro disconnect <source> <target>` | `disconnect` | `{ source, target }` |
| `piettro tell <session> <message>` | `tell` | `{ messageId, reply? }` |
| `piettro inbox` | `inbox` | `Message[]` |
| `piettro reply <message-id> <message>` | `reply` | `{ ok: true }` |
| `piettro note list` | `note_list` | `NoteSummary[]` |
| `piettro note get <id>` | `note_get` | `Note` |
| `piettro note set <id> <content>` | `note_set` | `Note` |
| `piettro note new [opções]` | `note_create` | `{ nodeId, note }` |

`spawn` aceita `--provider`, `--name`, `--role-name`, `--role-text`, `--model`,
`--agent`, `--icon` e `--accent`. `model` e `agent` são validados por
`agent_preset::validate_config` antes de chegar ao provider.

`tell` aceita `--wait`. O alvo tem de ser uma sessão de agente viva e ligada ao
remetente por uma edge do workspace ativo.

### 6.3 Eventos Tauri

| Evento | Direção | Payload |
| --- | --- | --- |
| `control:snapshot` | backend → frontend | `{ requestId }` |
| `control:create-terminal` | backend → frontend | `{ requestId, params }` |
| `control:connect` | backend → frontend | `{ requestId, source, target }` |
| `control:disconnect` | backend → frontend | `{ requestId, source, target }` |
| `control:note` | backend → frontend | `{ requestId, op, params }` |
| `control_respond` | frontend → backend | `{ requestId, result?, error? }` |
| `control_set_active_workspace` | frontend → backend | `{ workspaceId }` |

`control:snapshot` devolve nodes e edges atuais da store. O backend usa-o para
`list_nodes` e para o gate de topologia de `tell`, sem depender do debounce do
save.

### 6.4 Códigos de erro

| Código | Significado |
| --- | --- |
| `unauthorized` | Token ausente ou inválido |
| `bad_request` | JSON ou payload inválido |
| `invalid_input` | Campo inválido ou fora dos limites |
| `not_found` | Nó, nota ou workspace inexistente |
| `session_not_found` | Sessão não está viva |
| `not_connected` | Sem edge entre remetente e alvo |
| `no_workspace` | Operação exige workspace/canvas aberto |
| `timeout` | Sem resposta do canvas ou do agente |
| `limit_exceeded` | Limite de sessões, inbox ou payload |
| `transport_error` | Falha de socket/pipe |
| `internal` | Falha inesperada |

### 6.5 Limites e timeouts

| Limite | Valor |
| --- | --- |
| Linha de request | 128 KiB |
| Mensagem de `tell` | 8 KiB |
| Conteúdo de note | 32 KiB |
| Inbox por sessão | 64 mensagens |
| Sessões vivas | 16 |
| Conexões de control concorrentes | 16 |
| Resposta do canvas | 30 s |
| `tell --wait` | 60 s |

## 7. Roadmap por fatias

### F0 — Contrato e ADRs

- [x] Definir estratégia, escopo e plataformas.
- [x] Definir contrato de comandos, eventos, erros, limites e timeouts.
- [x] Registar ADRs de transporte, store, sidecar, sessão e snapshot.
- [x] Criar este plano.

**Aceite:** contrato e ADRs aprovados; nenhuma feature de control implementada
antes desta base.

### F1 — Fundação e CI

- [x] Extrair `piettro-control` e criar o sidecar `piettro-cli` mínimo.
- [x] Implementar transporte Unix + named pipe atrás da mesma abstração.
- [x] Implementar token, endpoint, permissões e lifecycle.
- [x] Adicionar lookup `node_id → sessão` ao `TerminalManager`.
- [x] Adicionar o binário público `piettro` (target `piettro` no workspace
      Cargo).
- [x] Migrar o canvas para store compartilhado.
- [x] Criar `ControlBridge` persistente no `AppShell`.
- [x] Adicionar logger com redaction, CSP inicial e capabilities mínimas.
- [ ] Criar CI macOS/Windows/Linux com fmt, clippy, test, typecheck, lint,
      testes frontend e build. O workflow existe, mas ainda não correu no
      GitHub.

> **Estado:** `ping` validado em Unix; `ControlBridge`, snapshot para
> `list_nodes` e store única ligados. Logger com redaction, CSP inicial e
> sidecar de dev ativos. Named pipe compila, mas faltam validação em Windows e
> primeira execução verde do CI.

**Aceite:** `ping` funciona via Unix socket e named pipe; store é a fonte única;
CI verde nas três plataformas.

### F2 — `spawn` + `nodes`

- [x] Evento de criação mediado pela store.
- [x] Injeção de env e capability brief nas sessões.
- [x] `spawn` com provider, role, model/agent, título, ícone e cor.
- [x] `nodes` combina snapshot da store com sessões vivas por `node_id`.
- [ ] Sidecar empacotado em modo dev nas três plataformas. Script e
      `externalBin` prontos; validado em macOS.
- [x] Testes de pedido inválido, provider inválido, timeout, sessão morta e
      reload sem duplicação.

**Aceite:** um agente cria um nó, o nó aparece uma vez, e `nodes` mostra a sessão
viva sem persistir `sessionId`.

### F3 — `connect` + `disconnect`

- [ ] Mutação de edges na store com as mesmas regras da UI.
- [ ] Gate de topologia reutilizável para operações seguintes.
- [ ] Testes de self-loop, duplicata, tipo inválido, nó inexistente e workspace
      sem canvas.

**Aceite:** agente cria/remove edges e o grafo permanece íntegro em canvas e
notes.

### F4 — `notes`

- [ ] `note list|get|set|new`.
- [ ] Operações sobre a mesma store usada por `/notes`.
- [ ] Persistência imediata após mutação de control.
- [ ] Testes de concorrência, conteúdo grande, título, cor e nó inexistente.

**Aceite:** alterações feitas pelo agente aparecem na UI; alterações na UI
aparecem no control.

### F5 — `tell` + `inbox` + `reply`

- [ ] Escrita no PTY do agente alvo com CR.
- [ ] Mailbox com limite por sessão.
- [ ] `reply` e `tell --wait` com timeout de 60 s.
- [ ] Gate por edges atuais via `control:snapshot`.
- [ ] Recusar shell como alvo; apenas agentes.
- [ ] Testes com dois agentes falsos e fluxo real.

**Aceite:** agentes conectados conversam; desconectados recebem
`not_connected`; `--wait` bloqueia e recebe resposta.

### F6 — Hardening

- [ ] Redaction de token, env e params nos logs.
- [ ] CSP restritiva e capabilities mínimas.
- [ ] Permissões Unix `0600`; ACL restrita no named pipe.
- [ ] Limites de sessões, mensagens, notas, inbox, linha e conexões.
- [ ] Shutdown limpo de socket/pipe, pedidos pendentes e sidecar.
- [ ] Testes de abuso, timeout, payload grande, token errado e encerramento.

### F7 — QA multiplataforma

- [ ] Matriz manual em macOS, Windows e Linux.
- [ ] OpenCode, Codex e Claude quando disponíveis.
- [ ] Fluxos completos: spawn → connect → tell → reply; notes; reload; troca de
      workspace.
- [ ] Testes com agente falso no CI.
- [ ] Smoke de instalação e arranque em cada plataforma.

### F8 — Packaging e release

- [ ] Sidecar incluído nos bundles macOS, Windows e Linux.
- [ ] Resolução de caminhos do sidecar por plataforma.
- [ ] Assinatura/notarização macOS quando houver credenciais.
- [ ] Instaladores Windows e pacotes Linux.
- [ ] Release workflow, metadados, licença e CHANGELOG.
- [ ] Documentar limitações reais de cada plataforma.

### F9 — Docs finais

- [ ] README, PRD, ARCHITECTURE, DATA-MODEL, ROADMAP, DECISIONS, CONTRIBUTING e
      RELEASE.
- [ ] Atualizar docs do control channel e do CLI.
- [ ] Release audit final.

## 8. Quality gates

Cada fatia só termina quando:

- `cargo fmt --check` passa.
- `cargo clippy --all-targets -- -D warnings` passa.
- `cargo test` passa.
- `pnpm typecheck` passa.
- `pnpm lint` passa.
- `pnpm test` passa.
- `pnpm build` passa.
- Smoke manual da fatia foi feito.
- Docs e ADRs afetados foram atualizados.
- Nenhum warning novo foi introduzido.

`pnpm format` global não é gate enquanto houver falha pré-existente; usar Prettier
direcionado aos ficheiros alterados.

## 9. Riscos

| Risco | Mitigação |
| --- | --- |
| ACL do named pipe no Windows | Spike em F1; fallback documentado via ADR |
| Packaging do sidecar nos três bundles | Empacotar e testar cedo em F1/F2 |
| Migração do `CanvasBoard` para store controlada | Testes de canvas e notes antes de control |
| Concorrência UI ↔ control | Store única, mutações serializadas e persistência explícita |
| Notarização macOS e packaging Linux | Workflow de release separado e documentado |
| Divergência do reference | Testes de contrato e ADRs para cada divergência |
| Agentes reais no CI | Agente falso que invoca o CLI; matriz real manual |

## 10. Change control

- Mudanças de contrato exigem atualização deste plano e de um ADR.
- Mudanças de arquitetura exigem ADR novo ou revisão do ADR afetado.
- Commits são pequenos, separados por concern e só são feitos quando pedidos.
