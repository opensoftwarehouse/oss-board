# Docs

Everything about how this project is built and why. Load only the file you need.

| File | What it holds |
| --- | --- |
| [architecture.md](architecture.md) | The big picture: pieces, how they talk, where each lives |
| [glossary.md](glossary.md) | Domain words (workspace, project, task, rank…) and what they mean here |
| [testing.md](testing.md) | Test layers, commands, and the regression-test rule |
| [backend-plan.md](backend-plan.md) | Phases from the demo to the real API, and what to fix in the contract first |
| [handoff-real-backend.md](handoff-real-backend.md) | What the real-backend branch left to do; delete once its list is empty |
| [open-questions.md](open-questions.md) | Decisions not made yet, with options, for Diório and Luan to settle |
| [sources.md](sources.md) | External references the decisions were based on |
| [adr/](adr/) | Architecture Decision Records: one decision per file, with alternatives and why they lost |
| [integrations/echo.md](integrations/echo.md) | How to use echo and this board together through MCP |

## ADR index

| # | Decision | Status |
| --- | --- | --- |
| [0001](adr/0001-monorepo.md) | Monorepo: `apps/web`, `apps/desktop`, `crates/api`, `docs` | Accepted |
| [0002](adr/0002-backend-rust-axum-sqlx.md) | Backend in Rust with Axum + sqlx on Postgres (Neon) | Accepted |
| [0003](adr/0003-realtime.md) | Realtime behind a `Realtime` interface + contract tests | Accepted |
| [0004](adr/0004-auth.md) | API owns auth; GitHub OAuth; same-origin proxy | Partly superseded by 0018 |
| [0005](adr/0005-frontend-data.md) | TanStack Query + optimistic updates + realtime cache patches | Accepted |
| [0006](adr/0006-ordering-fractional-index.md) | Card order by fractional index | Accepted |
| [0007](adr/0007-mcp-and-tokens.md) | Personal access tokens; MCP server inside the API | Accepted |
| [0008](adr/0008-workspaces-and-roles.md) | Multi-workspace, roles, invites | Accepted |
| [0009](adr/0009-testing-and-regressions.md) | Automated tests in CI; every bug fix ships a regression test | Accepted |
| [0010](adr/0010-desktop-tauri.md) | Desktop app with Tauri | Planned |
| [0011](adr/0011-license-mit.md) | MIT license | Accepted |
| [0012](adr/0012-frontend-first-demo.md) | Build the UI first as a backend-free demo | Accepted |
| [0013](adr/0013-app-surface-shape.md) | The board is softer than the brand site: rounded lanes and cards, drag lift, juice | Accepted |
| [0014](adr/0014-night-identity.md) | The app adopts the Night identity from oss-house /brand2: night seeds, 10px radius, sans labels, dark by default | Accepted |
| [0015](adr/0015-dither-surfaces-and-hues.md) | Dither scenes from oss-house as the app's imagery, named label hues, the coss sidebar | Accepted |
| [0016](adr/0016-demo-agents.md) | Simulated MCP agents with cursors on the board, demo only, off by default | Accepted |
| [0017](adr/0017-performance.md) | Dither scenes render in a Web Worker, panel/palette/agents load off the critical path, no-cache pages for bfcache | Accepted |
| [0018](adr/0018-auth-better-auth.md) | Better Auth in the web app signs people in; the Rust API verifies its JWTs via JWKS | Accepted |
| [0019](adr/0019-server-side-encryption.md) | Private fields encrypted per column on the server (AES-256-GCM), no E2EE, so agents keep working | Proposed · implemented; field list pending Luan's ok |
| [0020](adr/0020-turborepo.md) | Turborepo runs every task across the JS and Rust packages; the crate joins through a package.json that calls cargo | Accepted |
| [0021](adr/0021-websocket-auth.md) | The WebSocket authenticates with the JWT in its first message, not a cookie (no cross-site hijacking) or the URL (logs) | Accepted |
| [0022](adr/0022-agent-cursors.md) | Agents name themselves (`X-Agent-Name`, `X-Agent-Color`) and their writes draw a cursor, always shown with the token owner | Accepted |
| [0023](adr/0023-presence-and-lan-cursors.md) | People's pointers ride the socket with their own skins; per device, a direct LAN link (WebRTC, no STUN/TURN) carries pointers only | Accepted |
| [0024](adr/0024-image-attachments.md) | Task images in Postgres, encrypted like descriptions, PNG/JPEG/WebP/GIF up to 5 MB, typed from their bytes | Accepted |
| [0025](adr/0025-tasks-form-in-their-column.md) | A new task forms in its column from a dither mold; Tab fills its slots, Enter creates and stays; the new task dialog is gone | Accepted |
| [0026](adr/0026-landing-page.md) | `/` is a landing page built around the app's own board (twice, to show realtime), on isolated in-memory demos; its look is its own and has no yellow | Proposed |
| [0027](adr/0027-landing-analytics.md) | PostHog (US) on the demo build only: session replay, scroll depth and the landing-to-demo funnel, through a same-origin `/ingest` proxy, no cookies, off without a key | Proposed |

New ADR: copy the shape of an existing one, take the next number, add it here.
