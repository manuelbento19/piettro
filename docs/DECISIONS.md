# Piettro — Architecture Decision Records

> **Status:** Revisto em 2026-11-27
> **Formato:** Contexto · Decisão · Justificação · Consequências

---

## ADR-001 — Transporte local Unix no MVP

**Status:** Aceite para o MVP

### Contexto

O canal de controlo tem de ser local, sem porta de rede e com superfície
pequena. A referência usa um Unix domain socket e um stub inerte fora do Unix.

### Decisão

Usar um Unix domain socket em `$APP_DATA/control.sock`, publicado como
`PIETTRO_CONTROL_ENDPOINT`. O ficheiro é criado com permissão `0600` e removido
no shutdown. Windows fica fora deste MVP.

### Justificação

- não abre portas nem exige firewall;
- a ACL é simples e auditável;
- cobre macOS e Linux, onde o desenvolvimento e o CI do MVP acontecem;
- adiar named pipes evita código de ACL e testes de Windows sem validação.

### Consequências

- o control channel fica desligado em plataformas não Unix;
- F6 terá de reintroduzir o transporte Windows e a sua validação;
- o endpoint continua opaco para o CLI.

---

## ADR-002 — CLI `piettro` como binário de trabalho

**Status:** Aceite para o MVP

### Contexto

Os agentes precisam de stdout, stderr e exit codes convencionais. Reentrar o
binário GUI da aplicação torna isso pouco fiável, sobretudo no Windows.

### Decisão

Manter um binário Rust separado, `piettro`, com `ping`, `terminals`, `nodes`,
`spawn`, arestas, notas e mensageria. O caminho é publicado em `PIETTRO_CLI`.
Neste MVP o binário não é empacotado como external binary do Tauri.

### Justificação

- comportamento de consola consistente;
- testes do CLI sem arrancar a aplicação;
- menos configuração de packaging;
- evita o erro de nome entre `piettro` e um hipotético sidecar `piettro-cli`.

### Consequências

- releases distribuem o CLI ao lado do binário da app, sem `externalBin`;
- `PIETTRO_CLI` pode sobrepor o caminho encontrado ao lado da app;
- o CLI é compilado como membro do workspace antes de dev/build;
- o `PIETTRO_CLI` aponta para o executável de desenvolvimento;
- a compatibilidade CLI/protocolo continua a exigir versionamento conjunto.

---

## ADR-003 — Store compartilhada do canvas no frontend

**Status:** Aceite; F3 esclarece a cache derivada (ver ADR-006)

### Contexto

Nodes, edges, viewport e seleção já vivem em `useCanvasStore`. O control channel
precisa da mesma visão que o utilizador vê.

### Decisão

A store do frontend é a fonte única da verdade por workspace. SQLite persiste o
mesmo estado. O backend pode manter apenas uma cache derivada da topologia,
reconstruída a partir de snapshots; essa cache nunca autoriza mutações.

### Justificação

- evita divergência entre UI e SQLite;
- uma única implementação de operações de canvas;
- o backend permanece pequeno e fácil de testar;
- snapshots do control channel refletem exatamente o estado visível;
- F3 substitui a frase "backend sem topologia": a cache é derivada e descartável.

### Consequências

- operações de control assíncronas precisam de request ids e timeout;
- reloads não devem duplicar nós com `autoStart`;
- o `sessionId` nunca é persistido.

---

## ADR-004 — Sessões PTY ligadas a nós do canvas

**Status:** Aceite

### Contexto

Um nó do canvas pode representar um terminal ou um agente. A sessão PTY é
volátil e não deve ser confundida com o nó persistido.

### Decisão

O `TerminalManager` mantém o mapa `node_id -> sessão`. Um `spawn` bem sucedido
cria o nó no frontend e depois inicia a PTY no backend, devolvendo `nodeId` e
`sessionId`. A UI anexa-se à sessão existente pelo `node_id`; cada sessão pode
ter múltiplos sinks de eventos. O `sessionId` não é gravado na store nem no
SQLite.

### Justificação

- preserva a distinção entre estado persistido e processo vivo;
- permite reconstruir o canvas após restart sem sessões órfãs;
- simplifica a limpeza no shutdown.

### Consequências

- `nodes` enriquece o snapshot com `sessionId` quando existe sessão viva;
- sessões mortas desaparecem sem alterar o canvas;
- a UI precisa de tratar `sessionId` como informação de runtime;
- sair do canvas não termina sessões iniciadas por controlo.

---

## ADR-005 — Snapshot por request/response no control channel

**Status:** Aceite; F3 estende os eventos de mutação (ver ADR-006)

### Contexto

O backend não conhece a topologia do canvas. Ainda assim, `nodes` e `spawn`
precisam de validar o workspace e observar o resultado da mutação.

### Decisão

O backend emite `control:snapshot`, `control:create-terminal`,
`control:create-edge`, `control:delete-edge` ou `control:note` com um `requestId`
e um `workspaceId`. O frontend responde por `control_respond` com o resultado ou
erro. Ambos os lados validam o workspace; divergência produz
`workspace_mismatch`.

### Justificação

- mantém a store do frontend como autoridade;
- permite validação dentro do timeout do canal;
- evita uma segunda implementação autoritativa do grafo no backend;
- dá ao frontend oportunidade de recusar comandos fora do workspace aberto;
- F3 substitui a frase "backend não conhece a topologia" pela cache derivada.

### Consequências

- pedidos pendentes precisam de limpeza no shutdown;
- timeout é necessário para respostas perdidas;
- o frontend tem de incluir `workspaceId` em todas as respostas de topologia.

---

## ADR-006 — Grafo derivado e reconciliação de arestas

**Status:** Aceite

### Contexto

F3 pede observação do grafo e edição de arestas pelo canal de controlo. ADR-003
e ADR-005 afirmavam que o backend não guardava topologia. Essa formulação já não
descreve o sistema depois de F3.

### Decisão

O backend mantém uma cache por workspace, reconstruída a partir de
`control:snapshot`. A cache valida ids, extremos, self loops e duplicados, e
expõe `edges`, `connect` e `disconnect`. `connect` e `disconnect` continuam a
mutar primeiro a store do frontend e o SQLite; o backend apenas atualiza a
cache depois da resposta bem-sucedida.

Esta decisão substitui explicitamente as frases "backend sem topologia" e
"backend não conhece a topologia" em ADR-003 e ADR-005.

### Justificação

- preserva a store do frontend como fonte autoritativa;
- mantém uma única implementação das regras de conexão na UI;
- permite ao CLI observar o grafo sem depender diretamente do SQLite;
- deteta divergências entre cache e snapshot através da reconciliação.

### Consequências

- a cache é volátil e pode ser descartada sem perda de dados;
- handles permanecem opacos e não são interpretados pelo backend;
- o editor de arestas da canvas suporta apagar e inverter;
- novas operações de topologia devem passar pelo bridge antes de atualizar a cache.

---

## ADR-007 — Notas mediadas pela canvas

**Status:** Aceite

### Contexto

A referência expõe `note list|get|set|new` no CLI. As notas já são nós do canvas
persistidos pelo SQLite; o backend não deve manter uma segunda cópia
autoritativa.

### Decisão

Os comandos de notas geram `control:note` com `op` e `params`. O frontend aplica
a operação em `applyControlNote`, persiste quando há mutação e responde com a
nota ou lista de notas. O backend valida limites, workspace e forma da resposta,
mas não escreve notas diretamente.

### Justificação

- preserva ADR-003 e a fonte única da verdade;
- reusa as regras de posicionamento e tamanho existentes na canvas;
- mantém o contrato da referência com workspace explícito;
- evita divergência entre SQLite e memória do backend.

### Consequências

- `note list` e `note get` não gravam nem alteram o snapshot;
- `note set` e `note new` persistem antes de `control_respond`;
- título, cor e conteúdo são limitados no backend;
- erros de nota usam `invalid_input`.

---

## ADR-008 — Mensageria por sessão viva com gate de aresta

**Status:** Aceite

### Contexto

A referência usa `PIETTRO_SESSION_ID`, `tell`, `inbox`, `reply` e `--wait` para
coordenar agentes. O rewrite não infere o workspace ativo e usa uma cache de
grafo derivada por workspace.

### Decisão

Cada PTY recebe um `PIETTRO_SESSION_ID` e `PIETTRO_WORKSPACE_ID`. `tell` resolve
alvos por session id ou `node_id`, exige uma aresta entre os nós das sessões em
qualquer direção, entrega o texto na PTY destino como linha submetida e guarda a
mensagem numa mailbox em memória. `inbox` esvazia a mailbox da sessão; `reply`
acorda o waiter pelo id da mensagem; `--wait` devolve `reply: null` se expirar.

### Justificação

- mantém mensageria ligada a processos vivos, não a nós persistidos;
- usa a topologia visível do canvas como permissão de comunicação;
- preserva o fluxo da referência sem mover autoridade para o backend;
- evita persistência de mensagens e limpeza complexa no SQLite.

### Consequências

- mailboxes e waiters são voláteis e desaparecem no restart;
- sessões ligadas ao mesmo nó ou sem `node_id` não são bloqueadas pelo gate;
- mensagens e replies são limitadas por `MAX_MESSAGE_BYTES`;
- replies são correlacionados com a mensagem original pelo id do waiter;
- sessões guardam o workspace e mensagens não cruzam workspaces;
- `tell` devolve `{id, target, delivered, reply}`, `inbox` devolve
  `{messages: [{id, from, text}]}` e `reply` devolve `{id, replied: true}`;
- notas são projetadas como `{id, title, content}`, nunca como nós completos;
- inboxes são limitadas por `MAX_INBOX` e descartam as mais antigas;
- `--wait` usa `REPLY_TIMEOUT_SECS`.
