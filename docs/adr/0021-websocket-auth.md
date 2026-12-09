# 0021 — The WebSocket authenticates with the JWT in its first message

- Status: Accepted · 2026-12-09
- Builds on: ADR 0003 (realtime), ADR 0018 (Better Auth JWTs)

## Context

A browser cannot set headers on a WebSocket, so the `Authorization: Bearer` the REST calls use is not available on `/api/ws`. The two usual ways around it are a cookie, which the browser sends with the handshake, or a token sent as the first message after the socket opens.

## Decision

The client opens `/api/ws` without credentials and sends `{ "type": "auth", "token": "<jwt>" }` first. The server verifies it with the same `Verifier` the REST routes use, and closes the socket if no valid auth message arrives within a few seconds. Nothing else is accepted before it. Each topic subscription is then checked against the caller's role, as REST does.

The JWT lives 15 minutes, a socket much longer. The token is checked once, at connect; the client sends a fresh one when it reconnects, and refetches its open queries then (ADR 0003).

## Why not the cookie

- Browsers attach cookies to a WebSocket handshake started by **any** site, and WebSockets are not covered by CORS. A cookie-authenticated socket is open to cross-site WebSocket hijacking unless the server checks `Origin` on every handshake. A token in the first message is something another site does not have.
- The API already verifies Better Auth JWTs; a cookie would mean reading Better Auth's session store from Rust.

## Not in the query string

`/api/ws?token=…` would also avoid headers, but URLs end up in proxy and server logs.

## Consequences

- A membership removed while a socket is open keeps receiving events of that workspace until it reconnects. Accepted for v0; revisit by closing the member's sockets on `member.removed`.
  - Amended 2026-12-09: the server closes every socket after 10 minutes (code 4000). The client reconnects with a current token, and each topic is checked again, so a removed member, a revoked access token or an expired JWT stops receiving within 10 minutes. A refused token closes with 4401, and the client then asks for a new token instead of reusing its cached one.
- Access tokens (`oss_…`) can use the same first message, so bots can listen too.
