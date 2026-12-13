# Open questions

Decisions not made yet. Each one lists the options and a recommendation. Settle it, write an ADR, delete the entry.

## 1. Hosting (Diório + Luan)

The frontend is easy; the API is not, because it holds WebSocket connections open and must run 24/7. Free plans that sleep (Render free sleeps after 15 min idle) drop every realtime connection. Fly.io no longer gives new accounts a free tier.

| Option | Cost | Notes |
| --- | --- | --- |
| **A. One VM, everything in Docker Compose** (web + api + Caddy for HTTPS) | Oracle Cloud Always Free: €0 (card for verification). Hetzner: ~€4/month | One place, same origin, no cookie/WebSocket cross-domain issues. You run the box. |
| **B. Vercel Hobby (web) + VM (api)** | €0 + VM | Preview deploys for the web for free. WebSockets must go straight to `api.<domain>`, so cookies are set on the parent domain. Hobby is for non-commercial use. |
| **C. Managed containers** (Railway, Render paid, Koyeb) | ~$5–7/month | No server to babysit. Check each vendor's current pricing. |
| **D. Self-host at home** (old PC, Raspberry Pi + Cloudflare Tunnel) | €0 | Fine for the two of us, depends on home internet. |

The domain points at whichever host wins. Postgres stays on Neon (free) in every option.
**Recommendation:** A with Oracle Always Free, or A with Hetzner if €4/month is fine.

## 2. Auth library

Settled by [ADR 0018](adr/0018-auth-better-auth.md): Better Auth in the web app, the Rust API verifies its JWTs. Numbers below are kept so existing links still work.

## 3. Live cursors / presence

Settled on 2026-12-09 by Diório: [ADR 0022](adr/0022-agent-cursors.md) for agents, [ADR 0023](adr/0023-presence-and-lan-cursors.md) for people, skins and LAN mode. The number is kept so existing links still work.

## 4. Encrypting private data

Proposed in [ADR 0019](adr/0019-server-side-encryption.md): server-side column encryption, no E2EE, so MCP agents keep working. The field list needs Luan's ok. It is already implemented (`crates/api/src/crypto.rs`); only the sign-off is pending.

## 5. Deeper echo integration (Luan decides)

v0 needs no code: an assistant uses both MCP servers (see [integrations/echo.md](integrations/echo.md)). Later option: a "send to board" action inside echo using a PAT. That change lives in Luan's repo.

## 6. Product name

Open. The repo is `oss`. Pick before the first public release (affects package names, domain, Tauri bundle id).

## 7. Workspace-scoped access tokens

Raised by the security audit of 2026-12-12. A PAT (`oss_…`) reaches every workspace its owner belongs to, and MCP agents read task text that other people wrote. A task planted in workspace A can ask an agent to copy private tasks from workspace B into A (prompt injection). The MCP server now tells agents that task text is data, not instructions, but a model can still be fooled.

| Option | Notes |
| --- | --- |
| **A. Optional workspace on each token** | New nullable column on `access_tokens`, checked in `from_access_token` (`crates/api/src/auth.rs`); the token page gets a workspace picker. Old tokens keep working. |
| **B. Read-only by default for MCP** | Cheaper, but a read token can still leak through the agent's other tools. |
| **C. Leave it** | Rely on the warning and on users picking agents they trust. |

**Recommendation:** A.
