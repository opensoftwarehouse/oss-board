# Handoff: real backend (branch `feat/real-backend`)

Status as of 2026-12-08. This file lists what is done, how to run it, and what is left before the
WebSocket work. Delete it once the branch is merged and the list below is empty.

## Done (3 commits on top of `main`)

| Commit | What |
| --- | --- |
| `8fdefab feat(api): add the product schema and run migrations at boot` | `crates/api/migrations/0001_schema.sql`: users, workspaces, memberships, invites, projects, labels, tasks, task_labels, access_tokens. Migrations run in `main.rs` at boot; a failed migration exits with code 1. |
| `d10e404 feat: sign in with GitHub through Better Auth and verify its JWTs in the API` | Better Auth in Next (`apps/web/src/lib/auth.ts`, `/api/auth/[...all]`), GitHub provider, JWT plugin (EdDSA, 15 min). Rust verifies the JWT against the JWKS (`crates/api/src/auth.rs`) and mirrors the user into `users`. |
| `cf689eb feat(api): serve every ApiClient route over REST` | Every method of `ApiClient` (`apps/web/src/lib/api/client.ts`) has a Rust route in `crates/api/src/routes/`. Roles in `access.rs`, ranks in `rank.rs` (port of fractional-indexing 4.0.0). |

Tests: `cargo test` has 29 tests (unit, `auth.rs`, `health.rs`, `rest.rs`, `schema.rs`). All pass, and
clippy is clean. The web unit tests (106) and the web lint and typecheck passed at `d10e404`. The web
did not change after that commit.

Checked end to end: a JWT signed by Better Auth goes through the Next proxy to Rust `GET /me`.
Rust verifies it against the JWKS and creates the user row.

**Not checked:** a real GitHub sign-in. It needs a GitHub OAuth app (see below).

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

## Left to do, in order

### 1. `HttpApiClient` (phase 3, web half)

Add `apps/web/src/lib/api/http.ts` with a class that implements `ApiClient` against `/api/*`.
Next rewrites `/api/*` to Rust, except `/api/auth/*`; see `next.config.ts`.

- **Token.** Call `authClient.token()` from `@/lib/auth-client`, which uses the jwtClient plugin. Cache
  the token in memory and fetch a new one about a minute before its 15 minute expiry. Send it as
  `Authorization: Bearer <jwt>`.
- **401.** Drop the cached token and try once more. If the retry also gets 401, go to `/login`.
- **Errors.** Rust answers `{ status, code, message }`; see `crates/api/src/error.rs`. Axum's own
  rejections, such as a bad JSON body or a bad path, are plain text. Handle both cases.
- **JSON.** The JSON is camelCase on both sides. `assigneeId: null` clears the assignee, and leaving
  the field out keeps it.
- **No-content routes.** `deleteTask`, `removeMember`, `revokeInvite` and `revokeAccessToken` return 204.
- **Tests.** Test the client with a stubbed `fetch`: the token cache, the 401 retry and the error
  parsing.

### 2. Wire it by data source

- `src/lib/api/context.tsx` always calls `createDemoServices()` today. Add `createApiServices()` and
  pick it when `DATA_SOURCE === "api"`. `DATA_SOURCE` comes from `src/lib/data-source.ts`.
- In API mode, `demo` is `undefined`. `components/palette/command-palette.tsx` already checks
  `if (demo)`. Check any other demo-only UI, such as the simulated agents.
- In API mode, realtime is a no-op for now: `MemoryRealtime` with no publisher. The real one is the
  WebSocket (step 4).
- `User` in `src/lib/api/types.ts` has `email`, but Rust sends `avatarUrl` and no email. Change the
  type to match Rust, then fix the seed and the UI that shows the email.
- In API mode, ids are uuids. Look for code that parses or builds ids (`src/lib/api/ids.ts`, the
  routes).
- The app routes are `src/app/[workspace]/…`, keyed by workspace slug. Check that the slug lookup
  works with real data.

### 3. Screens (step 4 of the plan)

Each screen needs hooks in `src/lib/api/hooks.ts` and strings in the i18n files. Follow
`apps/web/AGENTS.md` and `apps/web/DESIGN.md`.

- **`/start`.** Sign-in lands here (`callbackURL` in `src/app/login/continue-button.tsx`). Send the
  user to their first workspace, or to `/new` when they have none.
- **`/new`.** Create a workspace: name and slug. A taken slug returns 409 with code `taken`. A user not in
  `SIGNUP_ALLOWLIST` gets 403.
- **Create project.** A dialog or page in the workspace. Admins and owners only.
- **`/invite/[token]`.** Accept an invite with `POST /invites/{token}/accept`. Handle these errors:
  - 410 `expired`;
  - 404 when the invite was revoked or used up, because a used-up invite is deleted;
  - 403 when a GitHub invite was made for another handle;
  - not signed in: go to `/login`, then come back to the invite.
- **Account page.** Shows name, handle and avatar, read-only. They come from GitHub, and
  `/update-user` is disabled on purpose. The page also lists access tokens: create one, show it once,
  revoke one (`/me/tokens`).
- **User menu.** Sign out with `authClient.signOut()`, then go to `/login`.

### 4. WebSocket (phase 4): do this with the user, they want to learn it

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

### 5. Docs to update when 1 to 3 land

- README (both languages) and `AGENTS.md`: how to run API mode.
- `docs/backend-plan.md`: mark phase 3 done.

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
