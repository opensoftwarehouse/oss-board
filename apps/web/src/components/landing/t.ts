export default {
  meta: {
    title: {
      en: "OSS · Tasks, without the wait",
      pt: "OSS · Tarefas, sem espera",
    },
    description: {
      en: "A keyboard-first task board for small teams and their agents. Every change lands at once, in every tab. Open source.",
      pt: "Um quadro de tarefas feito para o teclado, para times pequenos e seus agentes. Cada mudança chega na hora, em todas as abas. Código aberto.",
    },
  },
  nav: {
    keyboard: { en: "Keyboard", pt: "Teclado" },
    realtime: { en: "Realtime", pt: "Tempo real" },
    agents: { en: "Agents", pt: "Agentes" },
    github: { en: "GitHub", pt: "GitHub" },
    demo: { en: "Open demo", pt: "Abrir demo" },
  },
  hero: {
    title: { en: "Tasks,", pt: "Tarefas," },
    titleRest: { en: "without the wait.", pt: "sem espera." },
    lead: {
      en: "A keyboard-first board for small teams and their agents. Every change lands the moment you make it, in every tab.",
      pt: "Um quadro guiado pelo teclado para times pequenos e seus agentes. Cada mudança acontece no instante em que você a faz, em todas as abas.",
    },
    cta: { en: "Open the live demo", pt: "Abrir a demo ao vivo" },
    github: { en: "Star on GitHub", pt: "Estrela no GitHub" },
    live: { en: "Live demo", pt: "Demo ao vivo" },
    note: {
      en: "No account needed. Sample data, kept in this browser.",
      pt: "Sem conta. Dados de exemplo, guardados neste navegador.",
    },
    board: { en: "The OSS demo board", pt: "O quadro de demo do OSS" },
    try: { en: "Try the real board", pt: "Testar o quadro de verdade" },
  },
  manifesto: {
    en: "Most task boards make you wait. For a spinner after every drag. For a refresh to see what your team just moved. For the mouse, when your hands were already on the keys. OSS is a board that never asks you to wait.",
    pt: "A maioria dos quadros te faz esperar. Por um spinner depois de cada arraste. Por um refresh para ver o que o time acabou de mover. Pelo mouse, quando suas mãos já estavam no teclado. O OSS é um quadro que nunca te pede para esperar.",
  },
  stack: {
    title: {
      en: "From one key press to every screen",
      pt: "De uma tecla até todas as telas",
    },
    lead: {
      en: "Four layers, one path. Each change is applied on your screen first, then reaches everyone else.",
      pt: "Quatro camadas, um caminho. Cada mudança aparece primeiro na sua tela e depois chega a todo mundo.",
    },
    keyboard: { en: "Keyboard and palette", pt: "Teclado e paleta" },
    board: { en: "Optimistic board", pt: "Quadro otimista" },
    realtime: { en: "Realtime sync", pt: "Sincronização em tempo real" },
    agents: { en: "Agents over MCP", pt: "Agentes via MCP" },
    keyboardNote: {
      en: "A key press or ⌘K starts every change.",
      pt: "Uma tecla ou o ⌘K começa toda mudança.",
    },
    boardNote: {
      en: "It lands on your board at once, and rolls back if the server says no.",
      pt: "Ela aparece no seu quadro na hora, e desfaz se o servidor recusar.",
    },
    realtimeNote: {
      en: "Every open tab and teammate gets it in milliseconds.",
      pt: "Toda aba aberta e todo colega recebem em milissegundos.",
    },
    agentsNote: {
      en: "Agents read and write the same board, under the same rules.",
      pt: "Agentes leem e escrevem no mesmo quadro, pelas mesmas regras.",
    },
  },
  keyboard: {
    title: {
      en: "Unlike the board you use today",
      pt: "Diferente do quadro que você usa hoje",
    },
    lead: {
      en: "Designed for speed and built for the keyboard. Try it: press C, J or ⌘K.",
      pt: "Pensado para velocidade e feito para o teclado. Experimente: aperte C, J ou ⌘K.",
    },
    keysTitle: {
      en: "Built for your keyboard",
      pt: "Feito para o seu teclado",
    },
    keysBody: {
      en: "Create, find and move tasks without touching the mouse. ⌘K finds everything else.",
      pt: "Crie, encontre e mova tarefas sem tocar no mouse. O ⌘K encontra o resto.",
    },
    fastTitle: { en: "Nothing to wait for", pt: "Nada para esperar" },
    fastBody: {
      en: "Writes are optimistic and roll back on error. No spinners, no save button.",
      pt: "As escritas são otimistas e desfazem em caso de erro. Sem spinner, sem botão de salvar.",
    },
    k: {
      create: { en: "New task", pt: "Nova tarefa" },
      palette: { en: "Command palette", pt: "Paleta de comandos" },
      next: { en: "Next task", pt: "Próxima tarefa" },
      prev: { en: "Previous task", pt: "Tarefa anterior" },
      help: { en: "All shortcuts", pt: "Todos os atalhos" },
    },
  },
  twins: {
    title: {
      en: "Move it here. It's already there.",
      pt: "Mova aqui. Já está lá.",
    },
    lead: {
      en: "Below is the real app, open twice: once as you, once as a teammate on another screen. Drag a card on the left and watch the right.",
      pt: "Abaixo está o app de verdade, aberto duas vezes: uma como você, outra como um colega em outra tela. Arraste um card na esquerda e veja a direita.",
    },
    you: { en: "You", pt: "Você" },
    mate: { en: "Your teammate", pt: "Seu colega" },
    hint: { en: "Drag a card", pt: "Arraste um card" },
    waiting: { en: "Waiting for a change", pt: "Esperando uma mudança" },
    synced: { en: "Synced", pt: "Sincronizado" },
  },
  agents: {
    title: {
      en: "Agents that work the board with you",
      pt: "Agentes que trabalham no quadro com você",
    },
    lead: {
      en: "Claude and Codex move, label and close tasks through the same rules as your team, and every change says who made it.",
      pt: "Claude e Codex movem, rotulam e fecham tarefas pelas mesmas regras do seu time, e cada mudança diz quem a fez.",
    },
    link: { en: "Turn on agents in the demo", pt: "Ligar os agentes na demo" },
    shotAlt: {
      en: "Two agent cursors, Claude and Codex, moving tasks on the board",
      pt: "Dois cursores de agente, Claude e Codex, movendo tarefas no quadro",
    },
    feed: { en: "Activity", pt: "Atividade" },
    now: { en: "now", pt: "agora" },
    events: {
      claudeDone: {
        en: "moved OSS-14 to Done",
        pt: "moveu OSS-14 para Concluído",
      },
      codexLabel: { en: "labeled OSS-9 infra", pt: "rotulou OSS-9 como infra" },
      codexReview: {
        en: "moved OSS-8 to Review",
        pt: "moveu OSS-8 para Revisão",
      },
      claudeCreate: { en: "created OSS-15", pt: "criou OSS-15" },
    },
    soon: {
      en: "Simulated in the demo · MCP server ships with the API",
      pt: "Simulado na demo · servidor MCP chega com a API",
    },
  },
  close: {
    title: { en: "Press ↵ to start.", pt: "Aperte ↵ para começar." },
    lead: {
      en: "Open source under MIT. Made by OSS House.",
      pt: "Código aberto sob MIT. Feito pela OSS House.",
    },
  },
  footer: {
    made: { en: "Made by OSS House", pt: "Feito pela OSS House" },
    tagline: {
      en: "A keyboard-first board for small teams and their agents.",
      pt: "Um quadro guiado pelo teclado para times pequenos e seus agentes.",
    },
    product: { en: "Product", pt: "Produto" },
    project: { en: "Open source", pt: "Código aberto" },
    source: { en: "Source code", pt: "Código-fonte" },
    issues: { en: "Issues", pt: "Issues" },
    license: { en: "MIT license", pt: "Licença MIT" },
  },
};
