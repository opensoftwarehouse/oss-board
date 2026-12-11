export default {
  meta: {
    board: { en: "Board", pt: "Quadro" },
  },
  empty: {
    title: { en: "No tasks yet", pt: "Nenhuma tarefa ainda" },
    description: {
      en: "Add the first one and it lands in Backlog. Press C anywhere.",
      pt: "Adicione a primeira e ela entra no Backlog. Aperte C em qualquer lugar.",
    },
  },
  column: {
    empty: { en: "Nothing here", pt: "Nada aqui" },
    add: { en: "New task", pt: "Nova tarefa" },
    addIn: { en: "New task in {status}", pt: "Nova tarefa em {status}" },
    count: { en: "{count} tasks", pt: "{count} tarefas" },
    collapse: { en: "Fold {status}", pt: "Recolher {status}" },
    expand: { en: "Open {status}", pt: "Abrir {status}" },
  },
  composer: {
    placeholder: { en: "Task title", pt: "Título da tarefa" },
    hint: {
      en: "⇥ next · ↵ add · ⇧↵ add and open · esc close",
      pt: "⇥ próximo · ↵ adicionar · ⇧↵ adicionar e abrir · esc fechar",
    },
  },
  newTask: {
    title: { en: "New task", pt: "Nova tarefa" },
    descriptionPlaceholder: {
      en: "Steps, what you expected, what happened. Markdown works.",
      pt: "Passos, o que esperava, o que aconteceu. Markdown funciona.",
    },
    imagesAfter: {
      en: "Images upload once the task is created.",
      pt: "As imagens sobem assim que a tarefa é criada.",
    },
    createMore: { en: "Create more", pt: "Criar mais" },
    create: { en: "Create task", pt: "Criar tarefa" },
    discard: { en: "Discard draft", pt: "Descartar rascunho" },
    close: {
      en: "Close, keeping the draft",
      pt: "Fechar, guardando o rascunho",
    },
    closeShort: { en: "Close", pt: "Fechar" },
  },
  attachments: {
    title: { en: "Images", pt: "Imagens" },
    add: { en: "Add images", pt: "Adicionar imagens" },
    hint: { en: "Paste or drop screenshots", pt: "Cole ou arraste prints" },
    remove: { en: "Remove {name}", pt: "Remover {name}" },
    tooBig: { en: "{name} is over 5 MB.", pt: "{name} passa de 5 MB." },
    tooMany: {
      en: "A task holds up to 20 images; {name} was left out.",
      pt: "Uma tarefa guarda até 20 imagens; {name} ficou de fora.",
    },
    wrongType: {
      en: "{name} is not a PNG, JPEG, WebP or GIF image.",
      pt: "{name} não é uma imagem PNG, JPEG, WebP ou GIF.",
    },
    uploading: { en: "Uploading", pt: "Enviando" },
    failed: { en: "Did not upload", pt: "Não subiu" },
    retry: { en: "Try again", pt: "Tentar de novo" },
    unavailable: {
      en: "Not available",
      pt: "Indisponível",
    },
  },
  cardMenu: {
    label: { en: "Actions for {id}", pt: "Ações de {id}" },
    open: { en: "Open", pt: "Abrir" },
    copyId: { en: "Copy ID", pt: "Copiar ID" },
    copyLink: { en: "Copy link", pt: "Copiar link" },
    copied: { en: "Copied", pt: "Copiado" },
    copyFailed: {
      en: "Could not copy. The clipboard may be blocked.",
      pt: "Não foi possível copiar. A área de transferência pode estar bloqueada.",
    },
  },
  card: {
    open: { en: "Open {id}", pt: "Abrir {id}" },
  },
  agents: {
    toggle: { en: "Agents", pt: "Agentes" },
    hint: {
      en: "Simulated MCP agents working this board (sample)",
      pt: "Agentes MCP simulados trabalhando neste quadro (exemplo)",
    },
    reading: { en: "reading {id}", pt: "lendo {id}" },
    moving: { en: "moving {id}", pt: "movendo {id}" },
    labelling: { en: "tagging {id} {label}", pt: "marcando {id} {label}" },
    prioritising: {
      en: "raising {id}'s priority",
      pt: "subindo a prioridade de {id}",
    },
  },
  liveAgents: {
    created: { en: "created {id}", pt: "criou {id}" },
    moved: { en: "moved {id}", pt: "moveu {id}" },
    edited: { en: "edited {id}", pt: "editou {id}" },
    deleted: { en: "deleted {id}", pt: "apagou {id}" },
  },
  error: {
    title: {
      en: "Could not load the board",
      pt: "Não foi possível carregar o quadro",
    },
    description: {
      en: "Something went wrong reaching the data.",
      pt: "Algo deu errado ao buscar os dados.",
    },
    retry: { en: "Try again", pt: "Tentar de novo" },
  },
  missing: {
    title: { en: "Project not found", pt: "Projeto não encontrado" },
    description: {
      en: "It may have been removed, or the link is wrong.",
      pt: "Ele pode ter sido removido, ou o link está errado.",
    },
  },
  readOnly: {
    en: "View only",
    pt: "Somente leitura",
  },
  panel: {
    label: { en: "Task details", pt: "Detalhes da tarefa" },
    close: { en: "Close panel", pt: "Fechar painel" },
    delete: { en: "Delete task", pt: "Excluir tarefa" },
    title: { en: "Title", pt: "Título" },
    description: { en: "Description", pt: "Descrição" },
    descriptionPlaceholder: {
      en: "Add a description. Markdown works.",
      pt: "Adicione uma descrição. Markdown funciona.",
    },
    write: { en: "Write", pt: "Escrever" },
    preview: { en: "Preview", pt: "Prévia" },
    loadingDescription: { en: "Loading…", pt: "Carregando…" },
    descriptionFailed: {
      en: "Could not load the description.",
      pt: "Não foi possível carregar a descrição.",
    },
    nothingToPreview: {
      en: "Nothing to preview",
      pt: "Nada para pré-visualizar",
    },
    status: { en: "Status", pt: "Status" },
    priority: { en: "Priority", pt: "Prioridade" },
    assignee: { en: "Assignee", pt: "Responsável" },
    labels: { en: "Labels", pt: "Etiquetas" },
    noLabels: { en: "No labels", pt: "Sem etiquetas" },
    created: { en: "Created", pt: "Criada" },
    updated: { en: "Updated", pt: "Atualizada" },
    properties: { en: "Properties", pt: "Propriedades" },
    // the cover's caption names the generated scene
    landscapes: {
      farm: { en: "Farm", pt: "Fazenda" },
      industry: { en: "Industry", pt: "Indústria" },
      cosmos: { en: "Cosmos", pt: "Cosmos" },
      mountains: { en: "Mountains", pt: "Montanhas" },
      coast: { en: "Coast", pt: "Litoral" },
      desert: { en: "Desert", pt: "Deserto" },
    },
  },
};
