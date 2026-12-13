<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset="design/logo/svg/lockup-paper.svg">
  <img src="design/logo/svg/lockup-night.svg" alt="oss" width="280">
</picture>

**Um kanban rápido e em tempo real para times pequenos que vivem no teclado.**

Next.js e Rust · toda mudança aparece na hora em todo quadro aberto · teclado primeiro · agentes de IA trabalham no quadro via MCP

[Rodar a demo](#rodar-a-demo) · [Como funciona](#como-funciona) · [O que faz](#o-que-faz) · [Um tour rápido](#um-tour-rápido)

[English](README.md) · **Português (Brasil)**

<br>

<img src=".github/assets/oss-agents.webp" alt="O quadro com os agentes simulados ligados: cursores chamados Claude · MCP e Codex · MCP pegam cards e movem entre colunas sobre um fundo em dither" width="100%">

</div>

<br>

Um quadro kanban no espírito do Linear: ids de tarefa como `OSS-12`, arrastar e soltar, uma paleta de comandos e mudanças que aparecem para todo mundo no momento em que acontecem. A [OSS House](https://github.com/opensoftwarehouse) constrói para o próprio trabalho primeiro, e é código aberto desde o primeiro dia.

> **Nome provisório.** O nome do produto ainda está em aberto ([docs/open-questions.md](docs/open-questions.md)).

Código aberto sob MIT (veja [LICENSE](LICENSE)). Os nomes Claude e Codex na demo identificam agentes simulados. Este projeto não tem ligação com a Anthropic nem com a OpenAI.

## Status

**Demo de design, backend real em andamento.** Por padrão o app web roda sem backend: seus dados ficam no navegador, e duas abas abertas sincronizam em tempo real. Ele também pode entrar com GitHub e usar a API em Rust via REST, com toda mudança chegando por WebSocket ([docs/backend-plan.md](docs/backend-plan.md)), e agentes trabalham no quadro pelo servidor MCP. O app desktop vem a seguir.

## Como funciona

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/oss-how-it-works-light.png">
  <img src=".github/assets/oss-how-it-works-dark.png" alt="O quadro fala com a API em Rust por REST e recebe eventos em tempo real de volta. Agentes chegam à mesma API via MCP com um token de acesso pessoal. A API guarda tudo no Postgres via sqlx. Hoje o quadro roda num ApiClient simulado no navegador, e duas abas sincronizam via BroadcastChannel." width="100%">
</picture>

Toda tela lê e escreve por uma única interface, o `ApiClient`. Existem duas implementações: um mock no navegador (a demo) e o `HttpApi` para a API em Rust (Axum + sqlx sobre Postgres). As duas implementam o mesmo contrato, então a troca não muda nenhuma tela. O tempo real passa por uma única interface, o `Realtime`, e toda implementação passa pelos mesmos testes de contrato. O raciocínio está em [docs/architecture.md](docs/architecture.md) e nos [ADRs](docs/README.md) (em inglês).

## O que faz

- **Quadros kanban** com ids de tarefa por projeto (`OSS-12`), cinco status, prioridades, responsáveis e etiquetas coloridas.
- **Edição instantânea:** toda mudança aparece na tela antes da resposta do servidor. Se o servidor recusar, só aquela mudança volta atrás.
- **Tempo real:** toda mudança chega aos outros quadros abertos sem recarregar. Cada evento leva uma versão, então um evento atrasado nunca faz o quadro voltar no tempo.
- **Teclado primeiro:** `C` cria uma tarefa, `J`/`K` andam entre os cards, `1`–`5` mudam o status, `Cmd/Ctrl+K` abre a paleta de comandos e `?` lista todos os atalhos.
- **Painel da tarefa** com descrição em markdown e uma paisagem gerada como capa. O id da tarefa escolhe a cena, então uma tarefa sempre abre na mesma imagem.
- **Workspaces e papéis:** dono, admin, membro e leitor, checados por uma única regra de permissão. Convites por usuário do GitHub ou por link. Um link pode expirar em um dia, uma semana ou um mês, e pode ser limitado a 1, 10 ou 30 usos.
- **Agentes simulados** (só na demo): ligue "Agents" e cursores no estilo MCP leem, etiquetam e movem cards. É uma prévia de como agentes de verdade vão aparecer no quadro.
- **Inglês ou português do Brasil**, escuro por padrão, com tema claro.

Já entregue depois da demo: o schema no Postgres, login com GitHub (Better Auth), a API REST, tempo real via WebSocket, tokens de acesso pessoal e o servidor MCP. A seguir: um app desktop com Tauri. Também vai funcionar junto com o [echo](https://github.com/luannzin/echo).

## Um tour rápido

<table>
<tr>
<td width="50%"><img src="docs/screenshots/board.png" alt="O quadro: cinco colunas de cards sobre um fundo em dither bem leve"></td>
<td width="50%"><img src="docs/screenshots/panel.png" alt="Uma tarefa aberta no painel lateral, com uma paisagem de fazenda gerada como capa"></td>
</tr>
<tr>
<td><b>O quadro.</b> Cinco colunas, etiquetas coloridas e um campo em dither desenhado atrás das colunas num Web Worker.</td>
<td><b>Painel da tarefa.</b> As edições salvam quando você sai do campo. Cada tarefa abre na sua própria paisagem gerada.</td>
</tr>
<tr>
<td><img src="docs/screenshots/palette.png" alt="A paleta de comandos filtrando tarefas pela palavra api"></td>
<td><img src="docs/screenshots/members.png" alt="A página de membros com papéis, o que cada papel pode fazer, e convites"></td>
</tr>
<tr>
<td><b>Paleta de comandos.</b> <code>Cmd/Ctrl+K</code> acha qualquer tarefa pelo id ou título e roda qualquer ação.</td>
<td><b>Membros e papéis.</b> Mude papéis, convide por usuário do GitHub ou por link, e veja o que cada papel pode fazer.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/login.png" alt="A tela de entrada: Tasks, without the wait, ao lado de um campo de órbitas em dither"></td>
</tr>
<tr>
<td colspan="2"><b>Entrada.</b> Na demo, o botão abre o quadro com dados de exemplo guardados no seu navegador. No modo API, ele entra com GitHub.</td>
</tr>
</table>

## Rodar a demo

Precisa do [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Abra <http://localhost:3000>. Abra uma segunda aba para ver a sincronização em tempo real.

### Modo API

O app entra com GitHub e conversa com a API em Rust. Você também precisa de Docker, do Rust e de um [OAuth app do GitHub](https://github.com/settings/developers) com homepage `http://localhost:3000` e callback `http://localhost:3000/api/auth/callback/github`.

```bash
docker compose up -d
cp crates/api/.env.example crates/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Em `apps/web/.env.local`, defina `NEXT_PUBLIC_DATA_SOURCE=api`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `GITHUB_CLIENT_ID` e `GITHUB_CLIENT_SECRET`. Depois:

```bash
bun run --filter=@oss/web auth:migrate
bun run dev:all
```

O login cai em `/start`, que abre seu primeiro workspace ou pede para criar um. Toda mudança chega a todo quadro aberto pelo WebSocket da API (`/api/ws`, repassado pelo Next como o resto de `/api`).

Para um agente trabalhar no quadro, crie um token de acesso na página de conta e adicione o servidor MCP, por exemplo no Claude Code:

```bash
claude mcp add --transport http oss http://localhost:3000/api/mcp \
  --header "Authorization: Bearer oss_…"
```

As mudanças dele aparecem em todo quadro aberto, com um cursor que leva o nome do cliente.

Antes de commitar (o CI roda o mesmo):

```bash
bun run lint && bun run typecheck && bun run test
```

## Stack

Next.js 16 · React 19 · Base UI · Tailwind CSS 4 · TanStack Query · dnd-kit · better-intl (en, pt-BR) · Biome · Vitest · Playwright · Rust (Axum, sqlx) · Postgres · Better Auth · Turborepo. Planejado: Tauri.

## Docs

Como é construído e por quê: [docs/](docs/README.md) (em inglês). Para quem contribui e para agentes de IA: comece pelo [AGENTS.md](AGENTS.md). O logo, o código que gera ele e o guia de uso: [design/logo/](design/logo/README.md).

## Licenças

O código é MIT (veja [LICENSE](LICENSE)). As exceções:

- Geist e Geist Mono estão sob a SIL Open Font License 1.1. O `next/font` baixa as fontes no build e serve a partir do próprio app.
- Os componentes base em `apps/web/src/components/ui/` são adaptados do [coss ui](https://coss.com/ui) e do [shadcn/ui](https://ui.shadcn.com), sob as licenças de cada um.
- O motor de dither em `apps/web/src/components/scene/` vem do site da OSS House, e mudanças nele são feitas lá primeiro.
