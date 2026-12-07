# oss

A fast, realtime kanban for small teams who live on the keyboard. Built by [OSS House](https://github.com/opensoftwarehouse) for our own work first, open source from day one.

> Working name. The product name is still open.

## Status

**Design demo.** The web app runs with no backend: data lives in your browser, and two open tabs sync in realtime. The Rust API, GitHub login, MCP server and desktop app come next.

## What it will be

- Kanban boards with Linear-style task ids (`OSS-12`), drag-and-drop and instant, optimistic updates
- Realtime for everyone on the board
- Keyboard first: `C` to create, `Cmd/Ctrl+K` for everything
- Workspaces, roles (owner, admin, member, viewer) and invites
- GitHub login
- Access tokens and an MCP server, so bots and AI assistants can read and write tasks
- Works alongside [echo](https://github.com/luannzin/echo)
- Desktop app (Tauri)

## Run the demo

Needs [bun](https://bun.sh).

```bash
bun install
```

```bash
bun run dev
```

Open <http://localhost:3000>. Open a second tab to watch realtime sync.

The API (`crates/api`) is being built: see [docs/backend-plan.md](docs/backend-plan.md) and [crates/api/AGENTS.md](crates/api/AGENTS.md) to run it.

## Stack

Next.js 16 · React 19 · Base UI + shadcn · Tailwind CSS 4 · TanStack Query · dnd-kit · better-intl (en, pt-BR) · Biome · Vitest · Playwright. Rust (Axum, sqlx) · Postgres · Turborepo. Planned: Better Auth · Tauri.

## Docs

How it is built and why: [docs/](docs/README.md). Contributors and AI agents: start at [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)
