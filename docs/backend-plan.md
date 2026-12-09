# Backend plan

How we go from the backend-free demo (ADR 0012) to the real thing. Each phase ends with something that runs, tests that pass, and the demo still working. Decisions behind each step live in the ADRs linked.

## Before any Rust: fix the contract in the web app

The mock defines what the API serves (`apps/web/src/lib/api/client.ts`), so mistakes there become mistakes in Rust.

Status: done. The four points below are what changed, kept as the reason for the shapes Rust must serve.

1. **Realtime events match ADR 0003.** Today `RealtimeEvent` has no `id`, `version` or `actorId`. Without `version` a late event overwrites newer data; without `id` there is no dedupe. Add them to the envelope and make the cache patches ignore stale versions.
2. **Restore by id.** `restoreTask(task)` sends the whole task back and the mock stores it as is. A real server cannot trust a client-sent id, number, rank and dates. Use a soft delete (`deleted_at`) and `POST /tasks/:id/restore` with no body.
3. **Missing routes** in `ApiClient`: create workspace, create project, accept invite, list/create/revoke PATs.
4. **Send only what the screen needs.** The board and the palette never show a description, yet `listTasks` returns it for every task. Lists return the card fields only; `getTask` returns the description when the panel opens. Realtime events carry the changed fields plus `version`, not the whole task. The board loads faster, events stay small, and with Postgres `LISTEN/NOTIFY` later they fit its 8000-byte limit.

## Phase 0 — Skeleton

Status: done except migrations, which start with the schema in phase 1.

- Cargo workspace, `crates/api` with Axum, config from env, `tracing`.
- sqlx migrations, local Postgres in Docker Compose.
- `GET /health`.
- One error type that serializes to `{ status, code, message }`, the shape `ApiError` already expects.
- CI: `cargo fmt --check`, `clippy`, `cargo test` against Postgres.

## Phase 1 — Schema

Status: done (`crates/api/migrations/0001_schema.sql`, applied at boot).

`users`, `workspaces`, `memberships`, `invites`, `projects`, `tasks`, `labels`, `task_labels`, `access_tokens`. Users come from Better Auth (ADR 0018). `users` mirrors the name, handle and avatar from the verified token's claims, so member lists never read Better Auth's tables. It keeps no email.

- `tasks.rank` uses `COLLATE "C"`: fractional-index keys compare byte by byte, and the default collation would reorder cards (ADR 0006).
- `tasks.number` comes from a counter on the project, bumped with `UPDATE … RETURNING` in the same transaction as the insert. `max() + 1` hands out duplicates under concurrent creates.
- `tasks.deleted_at` for restore.
- Tokens (PATs, invite tokens) are stored hashed, never in plain text.

## Phase 2 — Sign-in (ADR 0018)

Status: done. `apps/web/src/lib/auth.ts` (GitHub, JWT with name, handle and avatar; `/update-user` disabled so nobody can rename their GitHub login), `crates/api/src/auth.rs` (JWKS cache, `CurrentUser` extractor). `NEXT_PUBLIC_DATA_SOURCE=api` switches the app to it; the demo stays the default.

- Better Auth in Next at `/api/auth/*`: GitHub provider, Postgres for its tables, JWT + JWKS.
- Next proxies the rest of `/api/*` and the WebSocket to Rust.
- Rust middleware: verify the JWT, load the caller's memberships.
- `SIGNUP_ALLOWLIST` guards who may create a workspace (ADR 0008).
- The sign-in page calls the real flow.

## Phase 3 — REST

Status: done. Rust: `crates/api/src/routes/`, `src/rank.rs`, `tests/rest.rs`. Web: `HttpApi` (`apps/web/src/lib/api/http.ts`) picked when `NEXT_PUBLIC_DATA_SOURCE=api`, plus the screens the real backend needs: `/start`, `/new`, `/invite/[token]`, create project, account with access tokens, sign out. Workspace slugs that name an app route are refused as taken.

- Every route of `ApiClient`, through one `require_role(workspace, min_role)` guard (ADR 0008), mirroring `permissions.ts`.
- Creating a task without a rank: the server needs the same algorithm as the `fractional-indexing` package. Port it or find a compatible crate, and cross-test both sides on the same inputs.
- In web: an `HttpApiClient` next to the mock, picked by env. No screen changes.

## Phase 4 — Realtime (ADR 0003)

Status: done. Rust: `crates/api/src/realtime.rs` (trait, in-memory hub, contract tests), `src/routes/ws.rs` (protocol in its header comment), task routes publish after commit, `tests/realtime.rs`. Web: `WebSocketRealtime` (`apps/web/src/lib/realtime/websocket.ts`), wired in `createApiServices()`. Task events go to `project:<id>`; project, label, member and invite events to `workspace:<id>`.

- `GET /api/ws`, auth on connect, permission check on every topic subscribe.
- In-memory `tokio::sync::broadcast` behind the `Realtime` trait.
- The Rust contract suite mirrors `realtime.contract.ts`; CI runs it.
- In web: `WebSocketRealtime`, refetch the project on reconnect.
- Fan-out skips the connection that made the write. The web client applies its own writes optimistically and keeps only the server's version (`acknowledge` in `hooks.ts`), so an echo of an older write of its own would overwrite a newer local edit. The HTTP write carries the tab's connection id so the server knows which socket to skip. `actorId` cannot do this: two tabs of one user share it.
- Known gap, healed by the reconnect refetch: a `task.created` delivered after a later `task.deleted` for the same task brings a deleted card back, because a client keeps no record of deleted ids.

## Phase 5 — PATs and MCP (ADR 0007)

Status: done except deleting the demo agents, which stay as the demo's showcase until the owner says otherwise. `/mcp` in `crates/api/src/mcp.rs`, tested end to end in `tests/mcp.rs`.

- Settings → Access tokens.
- `/mcp` with `rmcp`, Bearer PAT, the v0 tools calling the same services as REST.
- Agents show up on the board through realtime events (what they are doing, on which task). The demo layer (ADR 0016) is deleted.

## Encryption (ADR 0019)

Not a phase of its own; it lands with the tables it protects.

- Phase 0: the `crypto` module (AES-256-GCM, key ids, `DATA_KEYS`) with tests, and hashing for tokens.
- Phase 1: encrypted columns for the private fields in ADR 0019, as `bytea`.
- Phase 2, done: GitHub tokens, IP and user agent are never stored (`apps/web/src/lib/auth-privacy.ts`, ADR 0019 amendment); the email stays in Better Auth only.

## Later

Presence and cursors (open question 3), Postgres `LISTEN/NOTIFY` for more than one instance, deploy (open question 1), OAuth 2.1 for claude.ai connectors (ADR 0018), desktop (ADR 0010).
