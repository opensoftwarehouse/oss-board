# Backend plan

How we go from the backend-free demo (ADR 0012) to the real thing. Each phase ends with something that runs, tests that pass, and the demo still working. Decisions behind each step live in the ADRs linked.

## Before any Rust: fix the contract in the web app

The mock defines what the API serves (`apps/web/src/lib/api/client.ts`), so mistakes there become mistakes in Rust.

1. **Realtime events match ADR 0003.** Today `RealtimeEvent` has no `id`, `version` or `actorId`. Without `version` a late event overwrites newer data; without `id` there is no dedupe. Add them to the envelope and make the cache patches ignore stale versions.
2. **Restore by id.** `restoreTask(task)` sends the whole task back and the mock stores it as is. A real server cannot trust a client-sent id, number, rank and dates. Use a soft delete (`deleted_at`) and `POST /tasks/:id/restore` with no body.
3. **Missing routes** in `ApiClient`: create workspace, create project, accept invite, list/create/revoke PATs.

## Phase 0 — Skeleton

- Cargo workspace, `crates/api` with Axum, config from env, `tracing`.
- sqlx migrations, local Postgres in Docker Compose.
- `GET /health`.
- One error type that serializes to `{ status, code, message }`, the shape `ApiError` already expects.
- CI: `cargo fmt --check`, `clippy`, `cargo test` against Postgres.

## Phase 1 — Schema

`workspaces`, `memberships`, `invites`, `projects`, `tasks`, `labels`, `task_labels`, `access_tokens`. Users come from Better Auth (ADR 0018); our tables reference its user id.

- `tasks.rank` uses `COLLATE "C"`: fractional-index keys compare byte by byte, and the default collation would reorder cards (ADR 0006).
- `tasks.number` comes from a counter on the project, bumped with `UPDATE … RETURNING` in the same transaction as the insert. `max() + 1` hands out duplicates under concurrent creates.
- `tasks.deleted_at` for restore.
- Tokens (PATs, invite tokens) are stored hashed, never in plain text.

## Phase 2 — Sign-in (ADR 0018)

- Better Auth in Next at `/api/auth/*`: GitHub provider, Postgres for its tables, JWT + JWKS.
- Next proxies the rest of `/api/*` and the WebSocket to Rust.
- Rust middleware: verify the JWT, load the caller's memberships.
- `SIGNUP_ALLOWLIST` guards who may create a workspace (ADR 0008).
- The sign-in page calls the real flow.

## Phase 3 — REST

- Every route of `ApiClient`, through one `require_role(workspace, min_role)` guard (ADR 0008), mirroring `permissions.ts`.
- Creating a task without a rank: the server needs the same algorithm as the `fractional-indexing` package. Port it or find a compatible crate, and cross-test both sides on the same inputs.
- In web: an `HttpApiClient` next to the mock, picked by env. No screen changes.

## Phase 4 — Realtime (ADR 0003)

- `GET /api/ws`, auth on connect, permission check on every topic subscribe.
- In-memory `tokio::sync::broadcast` behind the `Realtime` trait.
- The Rust contract suite mirrors `realtime.contract.ts`; CI runs it.
- In web: `WebSocketRealtime`, refetch the project on reconnect.

## Phase 5 — PATs and MCP (ADR 0007)

- Settings → Access tokens.
- `/mcp` with `rmcp`, Bearer PAT, the v0 tools calling the same services as REST.
- Agents show up on the board through realtime events (what they are doing, on which task). The demo layer (ADR 0016) is deleted.

## Phase 6 — Encryption (open question 4)

Already true from phase 0: TLS in transit, Neon encrypts disks, secrets and tokens hashed. That stops a stolen disk or leaked dump, not whoever runs the server.

"Not even us" means end-to-end encryption: the browser encrypts, the server stores and relays ciphertext. Realtime keeps working (events carry ciphertext, clients decrypt), but the server, search and MCP agents cannot read those fields. So E2EE only on fields marked private. Blocked on the list of fields; then an ADR and a vetted library (WebCrypto / libsodium).

## Later

Presence and cursors (open question 3), Postgres `LISTEN/NOTIFY` for more than one instance, deploy (open question 1), OAuth 2.1 for claude.ai connectors (ADR 0018), desktop (ADR 0010).
