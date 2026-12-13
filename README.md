<div align="center">

<picture>
  <source media="(prefers-color-scheme: light)" srcset="design/logo/svg/lockup-paper.svg">
  <img src="design/logo/svg/lockup-night.svg" alt="oss" width="280">
</picture>

**A fast, realtime kanban for small teams who live on the keyboard.**

Next.js and Rust · every change lands live on every open board · keyboard first · AI agents work the board over MCP

[Run the demo](#run-the-demo) · [How it works](#how-it-works) · [What it does](#what-it-does) · [A quick tour](#a-quick-tour)

**English** · [Português (Brasil)](README.pt-BR.md)

<br>

<img src=".github/assets/oss-agents.webp" alt="The board with simulated agents switched on: cursors labelled Claude · MCP and Codex · MCP pick up cards and move them between columns over a dithered background" width="100%">

</div>

<br>

A kanban board in the spirit of Linear: task ids like `OSS-12`, drag and drop, a command palette, and changes that show up for everyone the moment they happen. [OSS House](https://github.com/opensoftwarehouse) builds it for its own work first, and it is open source from day one.

> **Working name.** The product name is still open ([docs/open-questions.md](docs/open-questions.md)).

Open source under MIT (see [LICENSE](LICENSE)). The Claude and Codex names in the demo label simulated agents. This project is not affiliated with Anthropic or OpenAI.

## Status

**Design demo, real backend in progress.** By default the web app runs with no backend: your data lives in the browser, and two open tabs sync in realtime. It can also sign in with GitHub and use the Rust API over REST, with every change pushed over a WebSocket ([docs/backend-plan.md](docs/backend-plan.md)), and agents work the board through its MCP server. The desktop app comes next.

## How it works

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/oss-how-it-works-light.png">
  <img src=".github/assets/oss-how-it-works-dark.png" alt="The board talks to the Rust API over REST and receives realtime events back. Agents reach the same API over MCP with a personal access token. The API stores everything in Postgres through sqlx. Today the board runs on a mock ApiClient in the browser, and two tabs sync over BroadcastChannel." width="100%">
</picture>

Every screen reads and writes through one `ApiClient` interface. Two implementations exist: a mock in the browser (the demo) and `HttpApi` for the Rust API (Axum + sqlx on Postgres). Both implement the same contract, so the swap changes no screen. Realtime goes through one `Realtime` interface, and every implementation passes the same contract tests. The reasoning is in [docs/architecture.md](docs/architecture.md) and the [ADRs](docs/README.md).

## What it does

- **Kanban boards** with per-project task ids (`OSS-12`), five statuses, priorities, assignees and coloured labels.
- **Instant edits:** every change shows on screen before the server answers. If the server says no, only that change rolls back.
- **Realtime:** every change reaches the other open boards without a refresh. Each event carries a version, so a late one never rolls the board back.
- **Keyboard first:** `C` creates a task, `J`/`K` move between cards, `1`–`5` set the status, `Cmd/Ctrl+K` opens the command palette, and `?` lists every shortcut.
- **Task panel** with a markdown description and a generated landscape cover. The task id picks the scene, so a task always opens on the same picture.
- **Workspaces and roles:** owner, admin, member and viewer, enforced by one permission guard. Invites by GitHub handle or by link. A link can expire after a day, a week or a month, and can be limited to 1, 10 or 30 uses.
- **Simulated agents** (demo only): switch on "Agents" and MCP-style cursors read, label and move cards. This previews how real agents will show up on the board.
- **English or Brazilian Portuguese**, dark by default, with a light theme.

Shipped since the demo: the Postgres schema, GitHub sign-in (Better Auth), the REST API, realtime over WebSocket, personal access tokens and the MCP server. Next: a Tauri desktop app. It will also work alongside [echo](https://github.com/luannzin/echo).

## A quick tour

<table>
<tr>
<td width="50%"><img src="docs/screenshots/board.png" alt="The board: five columns of task cards over a faint dithered field"></td>
<td width="50%"><img src="docs/screenshots/panel.png" alt="A task open in the side panel, with a generated farm landscape as its cover"></td>
</tr>
<tr>
<td><b>The board.</b> Five columns, coloured labels, and a dithered field drawn behind the lanes in a Web Worker.</td>
<td><b>Task panel.</b> Edits save when you leave the field. Each task opens on its own generated landscape.</td>
</tr>
<tr>
<td><img src="docs/screenshots/palette.png" alt="The command palette filtering tasks by the word api"></td>
<td><img src="docs/screenshots/members.png" alt="The members page with roles, what each role can do, and invites"></td>
</tr>
<tr>
<td><b>Command palette.</b> <code>Cmd/Ctrl+K</code> finds any task by id or title, and runs any action.</td>
<td><b>Members and roles.</b> Change roles, invite by GitHub handle or by link, and see what each role can do.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/login.png" alt="The sign-in page: Tasks, without the wait, next to a dithered orbit field"></td>
</tr>
<tr>
<td colspan="2"><b>Sign in.</b> In the demo, the button opens the board with sample data kept in your browser. In API mode it signs in with GitHub.</td>
</tr>
</table>

## Run the demo

Needs [bun](https://bun.sh).

```bash
bun install
bun run dev
```

Open <http://localhost:3000>. Open a second tab to watch realtime sync.

### API mode

The app signs in with GitHub and talks to the Rust API. You also need Docker, a Rust toolchain and a [GitHub OAuth app](https://github.com/settings/developers) with homepage `http://localhost:3000` and callback `http://localhost:3000/api/auth/callback/github`.

```bash
docker compose up -d
cp crates/api/.env.example crates/api/.env
cp apps/web/.env.example apps/web/.env.local
```

In `apps/web/.env.local`, set `NEXT_PUBLIC_DATA_SOURCE=api`, `BETTER_AUTH_SECRET` (`openssl rand -base64 32`), `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Then:

```bash
bun run --filter=@oss/web auth:migrate
bun run dev:all
```

Sign-in lands on `/start`, which opens your first workspace or asks you to create one. Every change reaches every open board through the API's WebSocket (`/api/ws`, proxied by Next like the rest of `/api`).

To let an agent work the board, create an access token on the account page and add the MCP server, for example in Claude Code:

```bash
claude mcp add --transport http oss http://localhost:3000/api/mcp \
  --header "Authorization: Bearer oss_…"
```

Its changes show on every open board with a cursor named after the client.

Before committing (CI runs the same):

```bash
bun run lint && bun run typecheck && bun run test
```

## Stack

Next.js 16 · React 19 · Base UI · Tailwind CSS 4 · TanStack Query · dnd-kit · better-intl (en, pt-BR) · Biome · Vitest · Playwright · Rust (Axum, sqlx) · Postgres · Better Auth · Turborepo. Planned: Tauri.

## Docs

How it is built and why: [docs/](docs/README.md). Contributors and AI agents: start at [AGENTS.md](AGENTS.md). The logo, its source and its usage guide: [design/logo/](design/logo/README.md).

## Licenses

The code is MIT (see [LICENSE](LICENSE)). The exceptions:

- Geist and Geist Mono are under the SIL Open Font License 1.1. `next/font` downloads them at build time and serves them from the app.
- The primitives in `apps/web/src/components/ui/` are adapted from [coss ui](https://coss.com/ui) and [shadcn/ui](https://ui.shadcn.com), under their own licenses.
- The dither engine in `apps/web/src/components/scene/` comes from OSS House's site, and changes to it land there first.
