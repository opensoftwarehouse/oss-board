// The landing page's copy. Claims here are checked against the ADRs and the
// code (docs/adr, crates/api/src/mcp.rs); keep them that way.
export default {
  meta: {
    title: {
      en: "A task board you use without leaving the keyboard",
      pt: "Um quadro de tarefas que você usa sem soltar o teclado",
    },
    description: {
      en: "A real-time, open source task board built for the keyboard. AI agents work the same board over MCP.",
      pt: "Um quadro de tarefas em tempo real, aberto e feito para o teclado. Agentes de IA trabalham no mesmo quadro por MCP.",
    },
  },
  nav: {
    label: { en: "Sections", pt: "Seções" },
    skip: { en: "Skip to content", pt: "Pular para o conteúdo" },
    home: { en: "OSS, home", pt: "OSS, início" },
    features: { en: "Features", pt: "Recursos" },
    live: { en: "Live", pt: "Ao vivo" },
    agents: { en: "Agents", pt: "Agentes" },
    keyboard: { en: "Keyboard", pt: "Teclado" },
    code: { en: "Code", pt: "Código" },
    updates: { en: "Updates", pt: "Novidades" },
    signIn: { en: "Sign in", pt: "Entrar" },
    demo: { en: "Try it", pt: "Experimentar" },
    menuOpen: { en: "Open menu", pt: "Abrir menu" },
    menuClose: { en: "Close menu", pt: "Fechar menu" },
  },
  hero: {
    chipTag: { en: "New", pt: "Novo" },
    chip: {
      en: "AI agents on the same board, over MCP",
      pt: "Agentes de IA no mesmo quadro, por MCP",
    },
    title: {
      en: "A task board you use without leaving the keyboard.",
      pt: "Um quadro de tarefas que você usa sem soltar o teclado.",
    },
    lead: {
      en: "Real time for everyone, a shortcut for what you do most, and AI agents working the same board you do.",
      pt: "Atualiza em tempo real para todo mundo, tem atalho para o que você mais faz e deixa agentes de IA trabalharem no mesmo quadro que você.",
    },
    demo: { en: "Try it now", pt: "Experimentar agora" },
    github: { en: "See on GitHub", pt: "Ver no GitHub" },
    note: {
      en: "No sign-up. The demo runs in your browser.",
      pt: "Sem cadastro. O demo roda no seu navegador.",
    },
    tabs: { en: "What to try on the board", pt: "O que testar no quadro" },
    tabBoard: { en: "Board", pt: "Quadro" },
    tabCreate: { en: "Create", pt: "Criar" },
    tabAgents: { en: "Agents", pt: "Agentes" },
    tabKeys: { en: "Keyboard", pt: "Teclado" },
    capBoard: {
      en: "This is the real board, with sample data that lives only in this tab. Drag a card, or click one and use J, K and 1–5.",
      pt: "Este é o quadro de verdade, com dados de exemplo que só existem nesta aba. Arraste um card, ou clique num e use J, K e 1–5.",
    },
    capCreate: {
      en: "A dither mold forms at the end of the column and thickens as the title comes in.",
      pt: "Um molde de dither se forma no fim da coluna e se adensa conforme o título entra.",
    },
    capAgents: {
      en: "Two simulated agents move cards and raise priorities. Each cursor carries the agent's name.",
      pt: "Dois agentes simulados movem cards e sobem a prioridade. Cada cursor leva o nome do agente.",
    },
    capKeys: {
      en: "Keys only: J goes down, 3 moves the card to In progress, 4 to Review.",
      pt: "Só teclado: J desce, 3 move o card para Em andamento, 4 para Revisão.",
    },
    typed: {
      en: "Review the landing copy",
      pt: "Revisar o texto da landing",
    },
  },
  built: {
    label: { en: "Open source, built with", pt: "Aberto e feito com" },
  },
  marquee: {
    en: "Tasks move. You keep building.",
    pt: "A task anda. Você segue construindo.",
  },
  story: {
    eyebrow: { en: "How it works", pt: "Como funciona" },
    title: {
      en: "Create. Together. Automate.",
      pt: "Criar. Juntos. Automatizar.",
    },
    lead: {
      en: "Three things the board does that a form never will.",
      pt: "Três coisas que o quadro faz e um formulário nunca fará.",
    },
    k1: { en: "Create", pt: "Criar" },
    t1: {
      en: "A task forms where it will live.",
      pt: "A task nasce onde vai morar.",
    },
    d1: {
      en: "Press C. A dither mold appears at the end of the column and thickens as you write. Tab walks priority, assignee and label; Enter creates and keeps the mold open for the next one.",
      pt: "Aperte C. Um molde de dither aparece no fim da coluna e se adensa conforme você escreve. Tab percorre prioridade, responsável e etiqueta; Enter cria e deixa o molde aberto para a próxima.",
    },
    k2: { en: "Together", pt: "Juntos" },
    t2: { en: "Every pointer, one board.", pt: "Cada cursor, um só quadro." },
    d2: {
      en: "People pick the color, shape and size of their pointer. Changes land without a reload, and a late event never undoes a newer one.",
      pt: "Pessoas escolhem cor, formato e tamanho do cursor. Mudanças chegam sem recarregar, e um evento atrasado nunca desfaz um mais novo.",
    },
    k3: { en: "Automate", pt: "Automatizar" },
    t3: {
      en: "Agents take the busy work.",
      pt: "Agentes pegam o trabalho braçal.",
    },
    d3: {
      en: "Connect Claude Code, Cursor or a script over MCP. Seven tools list, read, create, move, assign and reprioritize, and each agent draws its own named cursor.",
      pt: "Conecte Claude Code, Cursor ou um script por MCP. Sete ferramentas listam, leem, criam, movem, atribuem e mudam prioridade, e cada agente desenha o próprio cursor com nome.",
    },
  },
  features: {
    eyebrow: { en: "Features", pt: "Recursos" },
    title: {
      en: "Everything a board needs. Nothing else.",
      pt: "Tudo que um quadro precisa. Nada do resto.",
    },
    lead: {
      en: "Six pieces, each one in the product today.",
      pt: "Seis peças, todas no produto hoje.",
    },
    c1t: { en: "A task forms in its column", pt: "A task nasce na coluna" },
    c1d: {
      en: "Press C. A dither mold thickens as you write, and Enter creates the card.",
      pt: "Aperte C. Um molde de dither se adensa conforme você escreve, e Enter cria o card.",
    },
    c2t: { en: "Cursors with names", pt: "Cursores com nome" },
    c2d: {
      en: "People pick the color, shape and size of their pointer. Agents name themselves and pick a color.",
      pt: "Pessoas escolhem cor, formato e tamanho do cursor. Agentes se nomeiam e escolhem a cor.",
    },
    c3t: { en: "Agents over MCP", pt: "Agentes por MCP" },
    c3d: {
      en: "Seven tools and a personal access token. Each agent shows up on the board with a name and a cursor.",
      pt: "Sete ferramentas e um token pessoal. Cada agente aparece no quadro com nome e cursor.",
    },
    c4t: { en: "Keyboard first", pt: "Teclado primeiro" },
    c4d: {
      en: "J and K to move, 1–5 to set the status, ⌘K for the rest.",
      pt: "J K para andar, 1–5 para mover, ⌘K para o resto.",
    },
    c5t: {
      en: "Late never undoes new",
      pt: "Atrasado não desfaz o novo",
    },
    c5d: {
      en: "Every realtime event carries a version. What arrives stale is dropped.",
      pt: "Cada evento leva uma versão. O que chega velho é descartado.",
    },
    c6t: { en: "Open end to end", pt: "Aberto de ponta a ponta" },
    c6d: {
      en: "MIT license. The demo needs no backend at all.",
      pt: "Licença MIT. O demo roda sem backend nenhum.",
    },
  },
  stats: {
    s1v: { en: "7", pt: "7" },
    s1l: { en: "MCP tools for agents", pt: "ferramentas MCP para agentes" },
    s2v: { en: "⌘K", pt: "⌘K" },
    s2l: { en: "command palette", pt: "paleta de comandos" },
    s3v: { en: "MIT", pt: "MIT" },
    s3l: { en: "license, open code", pt: "licença, código aberto" },
    s4v: { en: "0", pt: "0" },
    s4l: {
      en: "backend services to run the demo",
      pt: "serviços de backend para o demo",
    },
  },
  forma: {
    eyebrow: { en: "Create", pt: "Criar" },
    title: {
      en: "A task forms in its column, not in a dialog.",
      pt: "A task nasce na coluna, não num diálogo.",
    },
    lead: {
      en: "Press C and a dither mold appears at the end of the column. It thickens as you write. Tab walks priority, assignee and label.",
      pt: "Aperte C e um molde de dither aparece no fim da coluna. Ele se adensa conforme você escreve. Tab percorre prioridade, responsável e etiqueta.",
    },
    k1: { en: "Opens the mold in the column", pt: "Abre o molde na coluna" },
    k2: {
      en: "Title, priority, assignee, label",
      pt: "Título, prioridade, responsável, etiqueta",
    },
    k3: {
      en: "Creates the task and keeps the mold open",
      pt: "Cria a task e deixa o molde aberto",
    },
    k4: { en: "Closes and keeps the draft", pt: "Fecha e guarda o rascunho" },
    try: {
      en: "Try it on the board above.",
      pt: "Teste no quadro acima.",
    },
  },
  live: {
    eyebrow: { en: "Live", pt: "Ao vivo" },
    title: {
      en: "Everyone on the same board, live.",
      pt: "Todo mundo no mesmo quadro, ao vivo.",
    },
    lead: {
      en: "Each person has their own cursor, in the shape and color they picked. Changes arrive without a reload, and what arrives late never undoes what is new.",
      pt: "Cada pessoa tem o próprio cursor, no formato e na cor que escolheu. Mudanças chegam sem recarregar, e o que chega atrasado nunca desfaz o que é novo.",
    },
    a: { en: "Arrow", pt: "Seta" },
    b: { en: "Dot", pt: "Ponto" },
    c: { en: "Ring", pt: "Anel" },
    events: { en: "Events arriving", pt: "Eventos chegando" },
    e1: { en: "applied", pt: "aplicado" },
    e2: { en: "dropped, v42 < v43", pt: "descartado, v42 < v43" },
  },
  agents: {
    eyebrow: { en: "Agents", pt: "Agentes" },
    title: {
      en: "AI agents work the board over MCP.",
      pt: "Agentes de IA trabalham no quadro por MCP.",
    },
    lead: {
      en: "Connect Claude Code, Cursor or a script with a personal access token. The agent joins with its own name and color, and its cursor shows whose token it is.",
      pt: "Conecte Claude Code, Cursor ou um script com um token de acesso pessoal. O agente entra no quadro com o próprio nome e cor, e o cursor dele mostra de quem é o token.",
    },
    format: {
      en: "// the format varies by client",
      pt: "// o formato varia por cliente",
    },
    token: {
      en: "The token is shown once and stored only as a hash. Read tokens only read.",
      pt: "O token aparece uma vez e fica guardado só como hash. Tokens de leitura só leem.",
    },
    tools: { en: "The seven tools", pt: "As sete ferramentas" },
    t1: {
      en: "List the projects you can see, with their keys and workspaces.",
      pt: "Lista os projetos que você vê, com chave e workspace.",
    },
    t2: { en: "List a project's tasks.", pt: "Lista as tasks de um projeto." },
    t3: { en: "Read one task.", pt: "Lê uma task." },
    t4: {
      en: "Create a task in a project.",
      pt: "Cria uma task num projeto.",
    },
    t5: {
      en: "Change title, description or priority.",
      pt: "Muda título, descrição ou prioridade.",
    },
    t6: {
      en: "Move a task to another column.",
      pt: "Move uma task para outra coluna.",
    },
    t7: {
      en: "Assign by GitHub handle, or unassign.",
      pt: "Atribui pelo handle do GitHub, ou desatribui.",
    },
    hint: {
      en: "In the demo the agents are simulated: turn them on in the board's Agents button. With the API running they are real MCP calls.",
      pt: "No demo os agentes são simulados: ligue no botão Agentes do quadro. Com a API no ar, são chamadas MCP de verdade.",
    },
  },
  keyboard: {
    eyebrow: { en: "Keyboard", pt: "Teclado" },
    title: {
      en: "Keyboard first. The mouse is optional.",
      pt: "Teclado primeiro. O mouse é opcional.",
    },
    lead: {
      en: "Hover the board and press keys. ⌘K opens the palette.",
      pt: "Passe o mouse no quadro e aperte teclas. ⌘K abre a paleta.",
    },
    jk: { en: "Next / previous task", pt: "Próxima / anterior" },
    arrows: { en: "Change column", pt: "Muda de coluna" },
    digits: { en: "Set the status", pt: "Define o status" },
    c: { en: "Create in the column", pt: "Cria na coluna" },
    enter: { en: "Open the task", pt: "Abre a task" },
    palette: { en: "Command palette", pt: "Paleta de comandos" },
    esc: { en: "Close", pt: "Fecha" },
  },
  code: {
    eyebrow: { en: "Code", pt: "Código" },
    title: { en: "Open end to end.", pt: "Aberto de ponta a ponta." },
    lead: {
      en: "MIT license. Next.js in the browser, Rust on the API, Postgres for the data. The demo needs no backend: swap the data source and the path changes.",
      pt: "Licença MIT. Next.js no navegador, Rust na API, Postgres nos dados. O demo roda sem backend nenhum: troque a fonte de dados e veja o caminho mudar.",
    },
    source: { en: "Data source", pt: "Fonte de dados" },
    demoTitle: { en: "Demo only", pt: "Só o demo" },
    apiTitle: { en: "With the API", pt: "Com a API" },
    copy: { en: "Copy", pt: "Copiar" },
    copied: { en: "Copied", pt: "Copiado" },
    p1t: { en: "Next.js in the browser", pt: "Next.js no navegador" },
    p1d: {
      en: "Demo and API are two implementations of the same ApiClient. An environment variable picks which one runs.",
      pt: "Demo e API são duas implementações do mesmo ApiClient. Uma variável de ambiente escolhe qual roda.",
    },
    p2t: { en: "Rust on the API", pt: "Rust na API" },
    p2d: {
      en: "Axum and sqlx. Realtime events carry a version, and the client ignores what arrives stale.",
      pt: "Axum e sqlx. Os eventos de tempo real levam uma versão, e o cliente ignora o que chega velho.",
    },
    p3t: { en: "Postgres for the data", pt: "Postgres nos dados" },
    p3d: {
      en: "Comes up with Docker Compose.",
      pt: "Sobe com Docker Compose.",
    },
    p4t: { en: "Tauri on the desktop", pt: "Tauri no desktop" },
    p4d: { en: "Not built yet.", pt: "Ainda não existe." },
    planned: { en: "planned", pt: "planejado" },
  },
  updates: {
    eyebrow: { en: "Updates", pt: "Novidades" },
    title: {
      en: "What changed in the project.",
      pt: "O que mudou no projeto.",
    },
    lead: {
      en: "For now this changelog is written by hand, from the ADRs and the merged PRs.",
      pt: "Por enquanto o changelog é montado à mão, a partir dos ADRs e dos PRs mergeados.",
    },
    e1t: {
      en: "A new task forms in its column",
      pt: "A task nova se forma na coluna",
    },
    e1d: {
      en: "A dither mold at the end of the column replaces the new task dialog.",
      pt: "Um molde de dither no fim da coluna substitui o diálogo de nova task.",
    },
    e2t: {
      en: "Cursors for people and agents",
      pt: "Cursores de pessoas e de agentes",
    },
    e2d: {
      en: "People pick color, shape and size. Agents name themselves and draw a cursor when they write.",
      pt: "Pessoas escolhem cor, formato e tamanho. Agentes se nomeiam e desenham um cursor quando escrevem.",
    },
    e3t: { en: "Images on tasks", pt: "Imagens nas tasks" },
    e3d: {
      en: "Paste, drop or pick a screenshot in the task panel. PNG, JPEG, WebP or GIF, up to 5 MB.",
      pt: "Cole, solte ou escolha um print no painel da task. PNG, JPEG, WebP ou GIF, até 5 MB.",
    },
    e4t: {
      en: "Simulated MCP agents in the demo",
      pt: "Agentes MCP simulados no demo",
    },
    e4d: {
      en: "Two agents move cards and raise priorities, each with a cursor.",
      pt: "Dois agentes movem cards e sobem a prioridade, cada um com cursor.",
    },
    e5t: {
      en: "Night identity and dither surfaces",
      pt: "Identidade Night e superfícies em dither",
    },
    e5d: {
      en: "Dark by default, with dither scenes as the imagery.",
      pt: "Escuro por padrão, com cenas em dither como imagem.",
    },
  },
  cta: {
    title: {
      en: "The board is open. Go ahead and touch it.",
      pt: "O quadro está aberto. Pode mexer.",
    },
    demo: { en: "Open the demo", pt: "Abrir o demo" },
    signIn: { en: "Sign in", pt: "Entrar" },
  },
  footer: {
    tagline: {
      en: "A real-time kanban board, open and made for the keyboard. By OSS House.",
      pt: "Um kanban em tempo real, aberto e feito para o teclado. Por OSS House.",
    },
    product: { en: "Product", pt: "Produto" },
    project: { en: "Project", pt: "Projeto" },
    account: { en: "Account", pt: "Conta" },
    license: { en: "MIT license", pt: "Licença MIT" },
    copyright: { en: "© OSS House", pt: "© OSS House" },
  },
};
