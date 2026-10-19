# 0002 — Backend: Rust, Axum, sqlx, Postgres on Neon

- Status: Accepted · 2026-10-18

## Decision

`crates/api` is a Rust service:

- **Axum** (on tokio/hyper/tower) for HTTP, WebSocket and the MCP endpoint.
- **sqlx** for Postgres: plain SQL, checked against the real schema at compile time, plain `.sql` migrations.
- **Postgres on Neon**; the code only depends on `DATABASE_URL`.

## Why

- Low memory and latency per instance, so cheap to host (matters, see open question 1) and fast.
- The team wants to learn Rust; this is a real but contained project to do it on.
- Axum is the default choice for new Rust APIs: tower middleware is shared by the whole ecosystem (tracing, timeouts, compression, CORS), and `rmcp` (the official MCP SDK) plugs into it as a tower service.
- sqlx keeps SQL visible. Anyone who knows SQL can read every query; the compiler rejects a query that does not match the schema.

## Trade-offs we accept

- Slower compiles and a steeper learning curve than TypeScript.
- No automatic type sharing with the frontend: types are generated from Rust (ADR 0001).
- Perceived speed in a Linear-like app comes mostly from the frontend (optimistic UI, local cache, ADR 0005). Rust makes the server cheap and fast; it does not replace that work.

## Alternatives

| Option | Why not |
| --- | --- |
| **Bun + Elysia + Drizzle** | Strongest alternative: one language, end-to-end types (Eden), built-in WebSocket pub/sub, same runtime as echo. Lost only because the team chose Rust for performance and learning. If Rust becomes a blocker, this is the fallback. |
| **Actix Web** | Slightly higher raw throughput; own actor/runtime model, less shared middleware. Axum is the more common default now. |
| **Rocket** | Friendliest macros, smaller ecosystem and slower releases. |
| **Loco** (Rails-like on Axum) | Generators and conventions are nice, but adds a framework layer to learn on top of Rust. |
| **SeaORM** | ActiveRecord-style ORM built on sqlx. More abstraction than we need; SQL is clearer. |
| **Diesel** | Strong compile-time DSL; async support is via a separate crate and the DSL is one more thing to learn. |
| **Supabase / Firebase as backend** | Fast start, but logic ends up in the vendor; weak fit for MCP, PATs and self-hosting. |

Sources: [sources.md](../sources.md#rust-backend-adr-0002).
