# 0018 — Better Auth in the web app signs people in; the Rust API checks its tokens

- Status: Accepted · 2026-12-07
- Supersedes: the "Owner" and "Session" parts of ADR 0004. GitHub as the provider and the same-origin setup still stand.
- Settles: open question 2 (auth library)

## Context

ADR 0004 had the Rust API run the GitHub OAuth flow and issue sessions itself. That meant writing OAuth, sessions and, for MCP v1, a full OAuth 2.1 authorization server by hand (ADR 0007). Better Auth already does all three, but it is TypeScript only, so it cannot live inside `crates/api`.

## Decision

Two processes, one job each:

```
apps/web  (Next, Better Auth at /api/auth/*)
  sign in with GitHub, create the user, keep the session cookie, sign out,
  issue short-lived JWTs, publish the public keys (JWKS)

crates/api  (Axum)
  everything else: workspaces, roles, invites, projects, tasks, labels,
  PATs, realtime WebSocket, MCP
  trusts a request only after verifying its JWT against the JWKS
```

- **Identity only.** Better Auth owns its own tables (user, session, account, verification). The Rust API reads the user id from the verified JWT and keeps every product table and every permission check itself (ADR 0008). We do not use Better Auth's organization or API-key plugins: permissions would then live in two runtimes, and our invites by GitHub handle don't fit their email invites.
- **Rust verifies, never issues.** It fetches the JWKS once, caches it, and refetches when it sees an unknown key id. It checks the signature, `iss`, `aud` and `exp`. No shared secret between the two processes.
- **Short tokens.** A JWT stays valid until it expires, so signing out reaches the Rust API only when the current token runs out. Tokens live minutes, not hours.
- **WebSocket.** Browsers cannot set headers on a WebSocket, so the token travels in the same-origin cookie or in the first message after connecting. Pick one when building it; both keep the token out of URLs and logs.
- **Machines keep PATs** (ADR 0007), checked by the Rust API, no JWT involved.
- **MCP v1.** Better Auth's OAuth 2.1 provider becomes the authorization server for claude.ai connectors; `/mcp` in Rust stays a resource server that verifies those tokens the same way.
- Better Auth's options and endpoint paths changed between 1.x releases and 2.x. Check the docs for the installed version, not memory or this ADR.

## Alternatives

| Option | Why not |
| --- | --- |
| **Auth by hand in Rust** (ADR 0004 as written) | One runtime, but we write OAuth, sessions and later an OAuth 2.1 server ourselves. Most of the risk for none of the product. |
| **Everything in TypeScript** (Better Auth + Bun API, the fallback in ADR 0002) | Simplest wiring, no JWT bridge. Gives up Rust, which the team chose for cost and to learn it. Still the fallback if Rust blocks us. |
| **Rust reads Better Auth's session table on every request** | Always-fresh revocation, but couples the Rust code to Better Auth's schema and adds a query per request. JWT + JWKS keeps them apart. |
| **Hosted auth (Clerk, WorkOS, Auth0)** | Lock-in, per-user cost, user data with a third party. Bad fit for self-hosting. |

## Consequences

- Same origin still holds: Next serves `/api/auth/*` itself and proxies the rest of `/api/*` and the WebSocket to Rust.
- The Rust API needs `AUTH_JWKS_URL`, `AUTH_ISSUER` and `AUTH_AUDIENCE`. Next needs the GitHub OAuth app and `DATABASE_URL` for Better Auth's tables.
- Both processes share one Postgres. Better Auth's tables are read-only for Rust, which only needs the user id from the token anyway.
