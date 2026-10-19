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

## 2. Auth library (Diório + Luan)

ADR 0004 fixes *who* owns auth (the Rust API) and the provider (GitHub). Open: *how* it is implemented.

| Option | Why not (yet) |
| --- | --- |
| **Hand-rolled in Rust** with the `oauth2` crate + a `sessions` table via sqlx + opaque cookie | *Recommended.* ~200 lines, no extra service, one source of truth for users, sessions and PATs. |
| **Better Auth** | Excellent, but TypeScript-only. It would need its own Node/Bun service next to the Rust API, so two backends share one users table. Its MCP/OAuth-provider plugin is attractive for v1 (see ADR 0007), so revisit then. |
| **Hosted (Clerk, WorkOS, Auth0)** | Vendor lock-in, cost per user, user data lives with a third party. Bad fit for a self-hostable open-source app. |
| **Self-hosted IdP (Zitadel, Keycloak, Ory)** | Another heavy service to run. Worth it only once we need SSO/SAML or a full OAuth 2.1 authorization server. |

## 3. Live cursors / presence (Luan decides)

Show other people's cursors and who is looking at which card, with a toggle to turn it off (per user, persisted).
Cost: extra WebSocket traffic (throttle cursor updates to ~20/s, never store them in the DB), one more topic type (`presence:<project>`). Fits ADR 0003 without changes.
**Recommendation:** presence avatars ("Luan is viewing") in v0 of the backend, cursors behind the toggle right after.

## 4. Encrypting private data (Diório + Luan)

Goal: data users consider private is unreadable even by us (whoever runs the server).

What is already true with any option: TLS in transit; Neon encrypts disks at rest. That protects against stolen disks, **not** against the server operator.

Real "not even us" means **end-to-end encryption (E2EE)**: the browser encrypts before sending, the server stores ciphertext only. Consequences we must accept:

- The server cannot search, sort or filter encrypted fields.
- MCP tools, bots and the Grok bot cannot read encrypted fields (they run server-side), unless the client decrypts.
- Sharing inside a workspace needs key exchange: each member has a key pair; the workspace key is wrapped for each member; removing someone means rotating the key.
- Lost key = lost data. Needs a recovery key the user stores.

Options:

| Option | Effort |
| --- | --- |
| **A. E2EE only for fields marked private** (e.g. a "private" description, private notes, attachments), rest plain + encrypted at rest | Medium. *Recommended.* Board, search, MCP keep working on everything else. |
| **B. E2EE everything** | High. Realtime still works (events carry ciphertext), but search and MCP mostly die. |
| **C. Server-side encryption with keys in a KMS** | Low. Protects against DB leaks, **not** against us. Does not meet the goal. |

To decide: which exact fields are "private"? Then write ADR + pick a vetted library (WebCrypto / libsodium), never hand-rolled crypto.

## 5. Deeper echo integration (Luan decides)

v0 needs no code: an assistant uses both MCP servers (see [integrations/echo.md](integrations/echo.md)). Later option: a "send to board" action inside echo using a PAT. That change lives in Luan's repo.

## 6. Product name

Open. The repo is `oss`. Pick before the first public release (affects package names, domain, Tauri bundle id).
