# Piettro — Architecture Decision Records

> **Status:** Aceites em 2026-11-16  
> **Formato:** Contexto · Alternativas · Decisão · Justificação · Consequências ·
> Revisão.

---

## ADR-001 — Transporte local multiplataforma para o control channel

**Status:** Aceite

### Contexto

A referência usa um Unix domain socket e um stub inerte fora do Unix. O rewrite
tem de suportar macOS, Windows e Linux desde o primeiro release, sem expor uma
porta de rede e sem duplicar o protocolo de aplicação por plataforma.

### Alternativas

1. Unix domain socket em macOS/Linux e loopback TCP com token no Windows.
2. Unix domain socket em todas as plataformas, com control desligado no Windows.
3. Unix domain socket e Windows named pipe, atrás de uma abstração comum.
4. HTTP ou WebSocket local com token.

### Decisão

Adotar um transporte local abstrato com duas implementações:

- macOS/Linux: Unix domain socket num diretório privado da aplicação, com
  permissão `0600`;
- Windows: named pipe local com ACL restrita ao utilizador atual.

O endpoint é publicado em `PIETTRO_CONTROL_ENDPOINT` como uma string opaca e
específica da plataforma. O token continua separado, em
`PIETTRO_CONTROL_TOKEN`, e é comparado em tempo constante.

A implementação inicial usa `interprocess::local_socket`, atrás de uma seam
pequena para permitir substituição se o spike de segurança ou packaging
encontrar limitações.

### Justificação

Named pipes são o IPC local nativo do Windows, não abrem portas, não exigem
firewall e permitem controlo de acesso pelo sistema. `interprocess` oferece uma
API comum para local sockets e named pipes, reduzindo duplicação.

### Consequências

- Há código de transporte específico por plataforma, mas o protocolo, dispatch e
  CLI são partilhados.
- Permissões e ACLs precisam de testes próprios.
- Empacotamento e resolução de endpoints passam a ser parte do release.
- Loopback TCP fica rejeitado por agora, evitando superfície de rede.

### Revisão

Rever no fim de F1 se:

- a ACL do named pipe não puder ser restringida ao utilizador;
- `interprocess` não cumprir os requisitos de segurança ou estabilidade;
- o custo de manutenção das duas implementações exceder o benefício.

---

## ADR-002 — CLI `piettro` como sidecar dedicado

**Status:** Aceite

### Contexto

A referência reentra o próprio binário da aplicação em modo CLI. No Windows, o
binário usa o subsystem GUI, o que torna stdout, stderr e exit codes pouco
confiáveis quando o mesmo executável é chamado a partir de um terminal.

### Alternativas

1. Re-entry do binário GUI da aplicação, como na referência.
2. Shell script ou wrapper que chama a aplicação com um modo especial.
3. Binário `piettro` dedicado, empacotado ao lado da aplicação.
4. Cliente HTTP separado.

### Decisão

Criar um binário `piettro` dedicado, parte do mesmo release da aplicação. O
binário é descoberto por `PIETTRO_CLI` e incluído no `PATH` das sessões.

O sidecar é empacotado como external binary do Tauri. Não há re-entry do binário
GUI.

### Justificação

- comportamento de consola consistente nas três plataformas;
- stdout/stderr e exit codes convencionais;
- testes do CLI sem arrancar a aplicação;
- separação clara entre UI, servidor de control e cliente;
- evita depender de detalhes do subsystem do Windows.

### Consequências

- Há um segundo artefacto para compilar, assinar, empacotar e versionar.
- A resolução do caminho do sidecar difere entre bundles.
- A versão do CLI deve ser compatível com a versão do protocolo da aplicação.

### Revisão

Rever se o empacotamento do sidecar se tornar um bloqueio de release ou se o
Tauri passar a oferecer um mecanismo portátil que cubra o caso GUI no Windows.

---

## ADR-003 — Store compartilhada do canvas no frontend

**Status:** Aceite

### Contexto

O rewrite já tem `useCanvasStore`, mas `CanvasBoard` mantém nodes e edges em
estado local do React Flow. As rotas de notes foram adicionadas ao produto e
podem divergir do canvas. O control channel precisa da mesma visão de nós, edges
e notas.

### Alternativas

1. Manter o estado local do `CanvasBoard` e sincronizar notes/control à parte.
2. Manter `CanvasView` montado entre rotas e sincronizar depois.
3. Tornar a store do frontend a fonte única por workspace.
4. Tornar o SQLite a fonte autoritária para todas as operações.

### Decisão

Tornar `useCanvasStore` a fonte única do canvas em execução, por workspace.

- `CanvasBoard` aplica alterações à store em vez de manter uma cópia
  autoritária.
- `CanvasPage`, `NotesPage` e `NoteDetailPage` leem a mesma store.
- A persistência em SQLite é um efeito da store.
- Mutações de UI atualizam a store e persistem com debounce.
- Mutações de control atualizam a store, persistem e só respondem depois de a
  persistência ter sucesso, salvo erro explícito.

### Justificação

Uma única fonte elimina divergências entre canvas, notes e control, e permite
que a bridge de control viva no shell sem depender da rota ativa.

### Consequências

- O `CanvasBoard` passa a ser controlado pela store; é uma migração com risco de
  regressão em seleção, drag, resize e edição.
- Notes passam a depender do ciclo de vida da store.
- O SQLite deixa de ser consultado para decisões que exigem estado atual do
  canvas.
- É necessário testar concorrência entre mutações da UI e do control.

### Revisão

Rever se a migração introduzir problemas de performance em canvases grandes ou
se o control passar a funcionar sem webview.

---

## ADR-004 — Mapeamento runtime `node_id ↔ sessão` no backend

**Status:** Aceite

### Contexto

A referência guarda `sessionId` no `data` do nó do canvas. Isso persiste estado
runtime, pode ficar obsoleto após reload e cria uma segunda fonte de verdade para
sessões. O rewrite já tem `SessionInfo.node_id`, mas ainda não tem lookup por nó.

### Alternativas

1. Persistir `sessionId` no canvas, como na referência.
2. Persistir uma tabela separada de sessões.
3. Manter o mapeamento apenas em memória no `TerminalManager`.

### Decisão

O `TerminalManager` é a fonte do mapeamento runtime entre `node_id` e sessão.

- Adicionar `find_by_node(node_id)` e lookup inverso quando necessário.
- `list_nodes` combina o snapshot da store com as sessões vivas.
- Respostas de control podem incluir `sessionId`, mas este nunca é gravado no
  canvas nem no SQLite.

### Justificação

- evita persistir estado efémero;
- elimina sessões mortas depois de reload;
- mantém o canvas serializável e independente do runtime;
- simplifica a limpeza quando o processo termina.

### Consequências

- `nodes` precisa de juntar duas fontes: store e `TerminalManager`.
- Um nó sem sessão viva é válido e aparece com `sessionId` ausente.
- O backend tem de lidar com mais de um runtime para o mesmo nó? Não no baseline:
  assume-se uma sessão viva por nó.

### Revisão

Rever se o produto passar a suportar múltiplas sessões por nó ou sessões sem nó.

---

## ADR-005 — Snapshot da store para operações de control

**Status:** Aceite

### Contexto

A referência lê o canvas diretamente do SQLite para algumas operações. O rewrite
persiste alterações da UI com debounce, pelo que o SQLite pode estar atrasado em
relação ao que o utilizador vê. Além disso, `/notes` pode estar ativo sem
`CanvasView` montado.

### Alternativas

1. Ler sempre o SQLite e aceitar o atraso do debounce.
2. Forçar um save antes de cada operação de control.
3. Pedir um snapshot atual à store do frontend.
4. Tornar o backend autoritário para o canvas.

### Decisão

O backend pede um snapshot atual ao frontend através do evento
`control:snapshot`, que devolve nodes e edges da store.

- `list_nodes` usa o snapshot e junta sessões vivas.
- O gate de `tell` usa as edges do snapshot.
- Mutações de control são entregues por eventos ao frontend, que atualiza a
  store, persiste e responde via `control_respond`.

A bridge que responde a estes eventos vive no `AppShell` e está disponível em
todas as rotas.

### Justificação

- elimina a janela de inconsistência do debounce;
- funciona com canvas e notes na mesma store;
- mantém as regras de validação do canvas num único lugar;
- evita duplicar a lógica de grafo no backend.

### Consequências

- O control channel depende da webview para operações de canvas.
- É preciso garantir que a bridge está registada antes de o servidor aceitar
  pedidos.
- Timeouts de 30 s cobrem canvas ocupado ou bridge indisponível.
- O backend não pode responder a operações de canvas se a janela estiver
  destruída; devolve `timeout` ou `no_workspace`.

### Revisão

Rever se o produto passar a ter múltiplas janelas, control headless ou um backend
autoritário de canvas.
