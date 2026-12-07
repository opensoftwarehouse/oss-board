# Sources

External references behind the decisions, gathered 2026-10-18. Secondary sources (blogs, comparisons) may be out of date; check the vendor or spec page before relying on a detail.

## Rust backend (ADR 0002)

- [Axum vs Actix Web vs Rocket — 2026 comparison (Reintech)](https://reintech.io/blog/axum-vs-actix-web-vs-rocket-rust-framework-comparison-2026)
- [Diesel vs SQLx vs SeaORM — 2026 comparison (Reintech)](https://reintech.io/blog/diesel-vs-sqlx-vs-seaorm-rust-database-library-comparison-2026)
- [Diesel's own comparison page](https://diesel.rs/compare_diesel/)
- Axum docs: <https://docs.rs/axum> · sqlx docs: <https://docs.rs/sqlx>

## Auth (ADR 0018)

Gathered 2026-12-07. Docs exist for several 1.x versions and a 2.x line; read the one matching the installed package.

- [Better Auth: JWT plugin](https://better-auth.com/docs/plugins/jwt)
- [Better Auth: OAuth 2.1 Provider](https://better-auth.com/docs/plugins/oauth-provider)
- [Better Auth: MCP plugin](https://better-auth.com/docs/plugins/mcp)
- [Better Auth with a non-Node backend (DEV)](https://dev.to/rogasper/bridging-the-gap-implementing-better-auth-with-non-node-backends-5dh4)

## MCP and connecting clients (ADR 0007)

- [MCP spec 2026-07-28 — client registration](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration.md)
- [WorkOS — MCP client identity: DCR vs CIMD](https://workos.com/blog/mcp-client-identity-dcr-cimd-auth-md)
- [WorkOS — What is MCP authorization](https://workos.com/blog/what-is-mcp-authorization)
- [Anthropic — Building custom connectors via remote MCP servers](https://support.anthropic.com/en/articles/11503834-building-custom-connectors-via-remote-mcp-servers)
- [LaunchMyStore — Connecting Claude as a custom connector (third-party)](https://docs.launchmystore.io/mcp/claude-ai-connector)
- rmcp (official Rust MCP SDK), `StreamableHttpService`: <https://docs.rs/rmcp>

## Hosting (open question 1)

- [Hosting & PaaS free tier comparison 2026 (AgentDeals)](https://agentdeals.dev/hosting-free-tier-comparison-2026)
- [Render — platforms with a real free tier in 2026](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026.md)

## echo

- <https://github.com/luannzin/echo> — local-first notes, PGlite in the browser, Tauri desktop, MCP over loopback.

## Design and motion (ADR 0012)

- OSS House design system: `apps/web/DESIGN.md` (synced from the oss-house repo).
- Emil Kowalski's design-engineering principles (animation decision framework, easing, press feedback).
- Apple, *Designing Fluid Interfaces* (WWDC 2018): response, interruptibility, springs, spatial consistency.
