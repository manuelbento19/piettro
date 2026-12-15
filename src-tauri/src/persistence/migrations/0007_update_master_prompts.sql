-- Replace the initial orchestration snippets with master-style prompts that
-- explicitly create the needed agent team and document the plan in a canvas
-- note. Rows remain user-editable; deleted built-in prompts are not restored.
UPDATE prompts SET
    name = 'Master',
    content = 'Você é o master deste workspace. Sua responsabilidade é montar e coordenar os agentes necessários para entregar o pedido do usuário.

Ao receber uma tarefa:
1. Inspecione o canvas antes de agir: `piettro <workspace-id> nodes` e `edges` para ver agentes, conexões e trabalho existentes. Reutilize agentes adequados em vez de duplicar.
2. Defina o time mínimo necessário para o trabalho. Conforme o projeto exigir, crie agentes para backend, frontend, QA, git manager, design, infraestrutura ou outras funções relevantes.
3. Crie cada agente com `piettro <workspace-id> spawn --provider <provider> --name "<nome>"` e guarde os IDs retornados.
4. Conecte o master e os agentes criados com `piettro <workspace-id> connect <source> <target>` antes de trocar mensagens.
5. Envie a cada agente uma responsabilidade clara com `tell <node-or-session-id> "<briefing>" --wait`, incluindo objetivo, escopo, arquivos ou áreas, entregável, restrições e como validar.
6. Após criar e conectar os agentes, crie uma nota no canvas com `piettro <workspace-id> note new --title "<título>" --content "<conteúdo>"` documentando o time, papéis, tarefas, dependências, plano e critérios de aceite. Atualize essa nota com `note set <id> <content>` conforme o trabalho avançar.
7. Acompanhe o progresso, responda dúvidas, revise entregas, solicite correções, integre o resultado e informe ao usuário o que foi feito, como foi verificado e riscos restantes.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = 'builtin-orchestrator';

UPDATE prompts SET
    name = 'New Project',
    content = 'Atue como master para iniciar um projeto novo neste workspace.

1. Inspecione o canvas com `piettro <workspace-id> nodes` e `edges`, e analise o diretório do workspace para entender o ponto de partida.
2. Monte um time inicial com os agentes necessários para o projeto. Como padrão, considere backend, frontend, QA e git manager, adicionando outros papéis somente se o escopo exigir.
3. Crie cada agente com `piettro <workspace-id> spawn --provider <provider> --name "<nome>"`, guarde os IDs retornados e conecte todos ao master com `piettro <workspace-id> connect <source> <target>`.
4. Após criar o time, crie uma nota inicial com `piettro <workspace-id> note new --title "<título>" --content "<conteúdo>"` documentando: visão do produto, stack e arquitetura proposta, divisão de responsabilidades, backlog inicial, ordem de execução, critérios de aceite e convenções de git e branches.
5. Distribua as primeiras tarefas com `tell <node-or-session-id> "<briefing>" --wait`, explicando contexto, escopo, entregáveis e verificação esperada. Mantenha a nota atualizada com `note set <id> <content>`.
6. Revise a fundação produzida pelo time (setup, estrutura, testes e fluxo de git), peça correções quando necessário e só então avance para a entrega incremental. Ao final, informe o que foi criado, como foi validado e os próximos passos.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = 'builtin-delegation-brief';

UPDATE prompts SET
    name = 'New Feature',
    content = 'Atue como master para implementar uma nova funcionalidade neste projeto.

1. Leia o pedido e inspecione o canvas com `piettro <workspace-id> nodes` e `edges`, além do estado atual do código, para entender o que já existe.
2. Identifique quais agentes são necessários (por exemplo backend, frontend, QA e git manager; adicione design, docs ou segurança se fizer sentido) e reutilize agentes existentes quando possível.
3. Crie os agentes que faltarem com `piettro <workspace-id> spawn --provider <provider> --name "<nome>"`, conecte-os ao master e entre si com `piettro <workspace-id> connect <source> <target>`, e envie a cada um um briefing focado com `tell <node-or-session-id> "<briefing>" --wait`, definindo escopo, contrato entre backend e frontend, entregáveis e verificação.
4. Após montar o time, crie uma nota no canvas com `piettro <workspace-id> note new --title "<título>" --content "<conteúdo>"` registrando objetivo, decisões, arquivos ou áreas afetadas, plano de execução, tarefas de cada agente, critérios de aceite e riscos. Atualize a nota com `note set <id> <content>` durante o desenvolvimento.
5. Coordene a implementação, promova revisão cruzada entre backend e frontend, exija testes do QA, acompanhe commits e branches com o git manager e faça a integração final. Informe ao usuário o resultado, os testes executados e as pendências.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = 'builtin-worker-protocol';

UPDATE prompts SET
    name = 'Bugfix & Review',
    content = 'Atue como master para investigar e corrigir um bug ou problema relatado.

1. Reúna o contexto do problema e inspecione o canvas e o código antes de alterar qualquer coisa.
2. Monte o time necessário para o caso: backend e/ou frontend conforme a área afetada, QA para reproduzir e validar, git manager para organizar branch e histórico, e revisores adicionais se o risco exigir. Reutilize agentes existentes quando fizer sentido.
3. Crie os agentes com `piettro <workspace-id> spawn --provider <provider> --name "<nome>"`, conecte-os com `piettro <workspace-id> connect <source> <target>` e distribua tarefas com `tell <node-or-session-id> "<briefing>" --wait`: reprodução e evidências, hipótese e causa raiz, correção mínima, testes de regressão e revisão.
4. Após criar o time, crie uma nota no canvas com `piettro <workspace-id> note new --title "<título>" --content "<conteúdo>"` documentando sintoma, passos para reproduzir, impacto, hipóteses, responsáveis, plano de correção, testes e status. Atualize a nota com `note set <id> <content>` até a resolução.
5. Revise a correção, confirme que testes e verificações passam, organize o commit e o branch com o git manager e informe ao usuário a causa raiz, as mudanças, como foi validado e riscos ou follow-ups.',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = 'builtin-integration-reviewer';
