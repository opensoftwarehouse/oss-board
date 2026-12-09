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

## 3. Live cursors / presence (decided 2026-12-09 by Diório: ADR 0022 for agents, ADR 0023 for people and LAN mode)

Show other people's cursors and who is looking at which card, with a toggle to turn it off (per user, persisted).
Cost: extra WebSocket traffic (throttle cursor updates to ~20/s, never store them in the DB), one more topic type (`presence:<project>`). Fits ADR 0003 without changes.
**Recommendation:** presence avatars ("Luan is viewing") in v0 of the backend, cursors behind the toggle right after.

Approved on 2026-12-09 by Diório, who leads the project, on top of cursors:
- **Agent cursors.** Done, see ADR 0022. An agent has no mouse; a write made with an access token carries the name and colour the agent gives itself, and clients animate a cursor to the card it touched, always labelled with the token owner.
- **Cursor skins.** Each user picks a colour from the label hues (ADR 0015, legible in both themes), a shape from a fixed set of our own SVGs, and a size (S/M/L). Stored on the user, sent once when joining a board's presence topic, not with every position. The token owner picks the skin of their agent. No uploads (hosting, moderation, SVG sanitising).
- Positions are relative to the board (a card or column plus a fraction), not screen pixels, so they land in the same place on every screen.
- **LAN peer-to-peer for presence only.** Cursors over WebRTC between machines on one network, with the WebSocket as signalling and as the fallback when a direct connection fails. Data events never go peer to peer: the server checks permissions and assigns versions. Only after measuring cursor latency over the WebSocket; the Tauri app (ADR 0010) can discover LAN peers more easily than a browser.

## 4. Encrypting private data

Proposed in [ADR 0019](adr/0019-server-side-encryption.md): server-side column encryption, no E2EE, so MCP agents keep working. The field list needs Luan's ok.

## 5. Deeper echo integration (Luan decides)

v0 needs no code: an assistant uses both MCP servers (see [integrations/echo.md](integrations/echo.md)). Later option: a "send to board" action inside echo using a PAT. That change lives in Luan's repo.

## 6. Product name

Open. The repo is `oss`. Pick before the first public release (affects package names, domain, Tauri bundle id).
