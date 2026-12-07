# 0001 — Monorepo

- Status: Accepted · 2026-10-18

## Decision

One repo, four top-level areas:

```
apps/web       Next.js frontend
apps/desktop   Tauri shell (planned)
crates/api     Rust API (planned)
docs/          this folder
```

JavaScript uses bun workspaces (`apps/*`); Rust uses a Cargo workspace (`crates/*`) once the API exists. Shared API types are generated from the Rust side later (e.g. `ts-rs` or OpenAPI), never hand-copied.

## Why

Frontend, API and the realtime contract change together. One PR can touch all three and CI checks all three.

## Alternatives

- **Separate repos per app**: cross-cutting changes need synchronized PRs; contract drift. Rejected.
- **Turborepo/Nx**: useful for caching at scale; overkill for two apps today. Revisit if CI gets slow. *Revisited: Turborepo adopted in ADR 0020 once the API joined the repo.*
