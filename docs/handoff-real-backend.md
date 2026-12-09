# Handoff: real backend (branch `feat/real-backend`)

Status as of 2026-12-09. This file lists what is done, how to run it, and what is left before the
WebSocket work. Delete it once the branch is merged and the list below is empty.

## Done

| Area | What |
| --- | --- |
| Schema | `crates/api/migrations/0001_schema.sql`. Migrations run at boot; a failed migration exits with code 1. |
| Sign-in | Better Auth in Next (`apps/web/src/lib/auth.ts`), GitHub provider, JWT plugin (EdDSA, 15 min). Rust verifies it against the JWKS (`crates/api/src/auth.rs`). |
| REST, Rust | Every `ApiClient` method has a route in `crates/api/src/routes/`. Slugs that name an app route (`api`, `invite`, `login`, `new`, `start`) are refused as `taken`; a vitest fails if a new top-level route is not in that list. |
| REST, web | `HttpApi` (`apps/web/src/lib/api/http.ts`): cached JWT, one retry on 401, then `/login?next=…`. `createApiServices()` in `context.tsx` picks it when `DATA_SOURCE === "api"`; realtime is a lone `MemoryRealtime` (no-op). Simulated agents exist in the demo only. `User` has `avatarUrl`, no email. |
| Screens | `/start`, `/new`, `/invite/[token]` (accept on click, never on load), create project (sidebar "+", admins and owners), `/[workspace]/settings/account` (profile, access tokens with a show-once secret), sign out in the user menu. |

Checked: web unit tests, lint, typecheck, `next build`, the e2e suite (pinned to the demo) and `cargo test`.

**Not checked:** a real GitHub sign-in through the new screens. It needs a GitHub OAuth app (see below).

## Run it locally

```bash
docker compose up -d                       # Postgres 18 on 127.0.0.1:55432
cp crates/api/.env.example crates/api/.env # then fill it in
cp apps/web/.env.example apps/web/.env.local
```

In `apps/web/.env.local`:

- Set `NEXT_PUBLIC_DATA_SOURCE=api`. The default is `demo`, which uses the mock and needs no backend.
- Set `BETTER_AUTH_SECRET` to the output of `openssl rand -base64 32`.
- Fill `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. To get them, create a GitHub OAuth app with:
  - homepage `http://localhost:3000`;
  - callback `http://localhost:3000/api/auth/callback/github`.

Then:

```bash
bun run --filter=@oss/web auth:migrate   # creates Better Auth's own tables (user, session, account, jwks)
bun run dev:all                          # web on :3000, api on its port from crates/api/.env
```

`bun run dev` alone still runs the demo mode, with no backend.

## Left to do

### 1. Try API mode by hand

Sign in with GitHub, create a workspace, a project and a task, invite a second account, create and
revoke an access token, sign out. Nothing here has run against a real GitHub app yet.

### 2. WebSocket (phase 4): do this with the user, they want to learn it

Do not start this alone. Notes to carry over:

- The `Realtime` interface and its contract tests are the boundary (ADR 0003). The WebSocket client
  must pass the same contract tests as `MemoryRealtime` and `BroadcastRealtime`.
- Every event carries `id`, `actorId` and `version`. The cache already drops stale events.
- Fan-out skips the connection that made the change. Send a client id header on mutations, so the
  server knows which socket to skip.
- Auth: a browser cannot set headers on a WebSocket. Send the JWT in the first message, or use a cookie.
  Pick one and write the reason down.
- On reconnect, refetch the open queries, because events may have been missed.
- Rust side: Axum's `ws` feature plus one broadcast channel per workspace. Publish after the
  transaction commits, never before.

### 3. Docs to update when the WebSocket lands

- README (both languages): drop "realtime between tabs is off in API mode".
- `docs/backend-plan.md`: mark phase 4 done.

## Caveats

- **Disk.** The Rust `target/` folder grows fast. Build with `CARGO_INCREMENTAL=0` and run
  `cargo clean` if space runs out.
- **Tests need a database.** `cargo test` needs `DATABASE_URL`, which `crates/api/.env` sets, and
  Postgres running.
- **Port 3000** may be taken by another local dev server. Next picks the next free port, and the
  GitHub callback URL must match the port in use.
- **JWKS.** The API fetches the JWKS over plain HTTP only (reqwest without TLS). That works because
  Next and Rust run side by side. Add TLS before they run on different hosts.
- **JWKS refetch.** On an unknown `kid`, the API fetches the JWKS again, at most once every 30 s.
  After a failed fetch, sign-ins fail for up to 30 s.
- **Allowlist.** When `SIGNUP_ALLOWLIST` is unset, anyone who signs in can create a workspace. The API
  logs a warning at boot. Set it before going public.
- **Two user tables.** Better Auth keeps its own `user` table. Ours is `users`, a mirror that Rust
  updates from the JWT claims on each request when something changed.
- **Handle conflict.** `users.handle` is unique and case-insensitive. Suppose GitHub user A renames
  and user B takes A's old handle. B's first request fails with a unique conflict until A signs in
  again. This is rare. Fix it if it ever happens.
- **Invite tokens.** Each invite stores the hash of its token plus an AES-GCM copy of the token, so
  admins can copy the link again. See the ADR 0019 amendment.
- **Unmerged branch.** The local branch `chore/update-deps` was never merged. Check it before you
  delete it.
