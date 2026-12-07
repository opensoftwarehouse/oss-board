# Architecture

A kanban task manager in the spirit of Linear: fast, realtime, keyboard-first, open source, built for the OSS House crew first.

## Pieces

```
apps/web       Next.js 16 frontend (OSS House brand)         ── today: backend-free demo
apps/desktop   Tauri shell around the web app                ── planned (ADR 0010)
crates/api     Rust: Axum HTTP + WebSocket + MCP, sqlx        ── planned (ADR 0002)
Postgres       Neon                                          ── planned
```

## How they talk (target)

```
browser / Tauri
  │  HTTPS  /api/auth/*  (sign-in, Better Auth in apps/web)   (ADR 0018)
  │  HTTPS  /api/*       (REST, JSON)        ┐
  │  WSS    /api/ws      (realtime events)   ├─ same origin, proxied to crates/api
  │                                          ┘  which verifies the JWT (ADR 0018)
assistants / bots (Claude Code, Cursor, Grok bot)
  │  HTTPS  /mcp     (MCP Streamable HTTP, Bearer PAT)   (ADR 0007)
  ▼
crates/api ── sqlx ──► Postgres (Neon)
     └─ Realtime (in-memory broadcast → Postgres LISTEN/NOTIFY later)   (ADR 0003)
```

## Request lifecycle of a card move

1. User drops a card. The UI moves it at once (optimistic) and computes a new `rank` between its neighbours (ADR 0006).
2. Frontend sends `PATCH /api/tasks/:id { status, rank }`.
3. API verifies the JWT and the caller's role (ADR 0008), writes one row, and publishes `task.moved` on the project topic.
4. Every other client subscribed to that project gets the event over WebSocket and patches its local cache (ADR 0005). No refetch.
5. If step 3 fails, the first client rolls back and shows a toast.

## Today: the demo

`apps/web` runs alone. `src/lib/api/mock.ts` implements the same `ApiClient` interface the Rust API will serve, stores data in memory + `localStorage`, and publishes events through a `BroadcastChannel` implementation of `Realtime`, so two open tabs already sync. Swapping in the real API means writing an HTTP `ApiClient` and a WebSocket `Realtime`; the UI does not change. See ADR 0012.

## Not decided yet

Hosting, live cursors, encryption of private data, product name. See [open-questions.md](open-questions.md).
