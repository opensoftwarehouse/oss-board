export default {
  meta: { title: { en: "Members", pt: "Membros" } },
  title: { en: "Members", pt: "Membros" },
  lead: {
    en: "Who can see and change this workspace.",
    pt: "Quem pode ver e alterar este workspace.",
  },
  table: {
    name: { en: "Name", pt: "Nome" },
    role: { en: "Role", pt: "Papel" },
    joined: { en: "Joined", pt: "Entrou" },
    remove: { en: "Remove {name}", pt: "Remover {name}" },
    you: { en: "you", pt: "você" },
  },
  roles: {
    title: { en: "What each role can do", pt: "O que cada papel pode fazer" },
    owner: {
      en: "Everything, including roles of other owners and deleting the workspace.",
      pt: "Tudo, inclusive papéis de outros donos e excluir o workspace.",
    },
    admin: {
      en: "Manage members and invites, create projects. Cannot change an owner.",
      pt: "Gerenciar membros e convites, criar projetos. Não altera um dono.",
    },
    member: {
      en: "Create, edit, move and delete tasks.",
      pt: "Criar, editar, mover e excluir tarefas.",
    },
    viewer: {
      en: "Read only. Sees the board and tasks, changes nothing.",
      pt: "Somente leitura. Vê o quadro e as tarefas, não altera nada.",
    },
  },
  invite: {
    title: { en: "Invite", pt: "Convidar" },
    link: { en: "Link", pt: "Link" },
    github: { en: "GitHub", pt: "GitHub" },
    role: { en: "Role", pt: "Papel" },
    createLink: { en: "Create invite link", pt: "Criar link de convite" },
    handle: { en: "GitHub username", pt: "Usuário do GitHub" },
    send: { en: "Invite", pt: "Convidar" },
    pending: { en: "Pending invites", pt: "Convites pendentes" },
    none: { en: "No pending invites", pt: "Nenhum convite pendente" },
    copy: { en: "Copy link", pt: "Copiar link" },
    revoke: { en: "Revoke", pt: "Revogar" },
    anyone: { en: "Anyone with the link", pt: "Qualquer pessoa com o link" },
    expiry: { en: "Expires", pt: "Validade" },
    expiresIn: {
      h24: { en: "1 day", pt: "1 dia" },
      h168: { en: "7 days", pt: "7 dias" },
      h720: { en: "30 days", pt: "30 dias" },
      never: { en: "Never expires", pt: "Sem validade" },
    },
    limit: { en: "Uses", pt: "Usos" },
    maxUses: {
      n1: { en: "1 use", pt: "1 uso" },
      n10: { en: "10 uses", pt: "10 usos" },
      n30: { en: "30 uses", pt: "30 usos" },
      none: { en: "No use limit", pt: "Usos ilimitados" },
    },
    usedOf: { en: "{uses}/{max} used", pt: "{uses}/{max} usados" },
    used: { en: "{uses} used", pt: "{uses} usados" },
    until: { en: "until {date}", pt: "até {date}" },
    onlyAdmins: {
      en: "Only admins and owners can invite people.",
      pt: "Só admins e donos podem convidar pessoas.",
    },
  },
  error: {
    title: {
      en: "Could not load members",
      pt: "Não foi possível carregar os membros",
    },
    retry: { en: "Try again", pt: "Tentar de novo" },
  },
};
