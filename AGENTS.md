# AGENTS.md

Kanban task manager (Linear-like, realtime, keyboard-first) by OSS House. Read only what your task needs.

## Map

| Path | What | Local rules |
| --- | --- | --- |
| `apps/web` | Next.js 16 frontend, OSS House brand | `apps/web/AGENTS.md` |
| `apps/desktop` | Tauri shell (planned) | — |
| `crates/api` | Rust API: Axum + sqlx, phases 0-5 of `docs/backend-plan.md` done | `crates/api/AGENTS.md` |
| `docs/` | Architecture, ADRs, open questions | `docs/README.md` is the index |
| `design/logo` | The planet mark: source, kit, usage guide | `design/logo/README.md` |

## Commands (repo root, bun + Turborepo)

Every script runs through `turbo` across `apps/*` and `crates/*` (ADR 0020). Add `--filter=@oss/web` or `--filter=@oss/api` to run one package.

```
bun install
bun run dev          # web demo on :3000, no backend needed
bun run dev:all      # web + api (needs crates/api/.env and `docker compose up -d`)
                     # API mode: NEXT_PUBLIC_DATA_SOURCE=api in apps/web/.env.local (README, "API mode")
bun run lint         # biome, cargo fmt + clippy
bun run typecheck    # tsc, cargo check
bun run test         # vitest, cargo test (api tests need Postgres)
bun run test:e2e     # playwright
bun run build
```

## Rules

- **Bug fix = regression test.** Reproduce the bug in a failing test under `apps/web/tests/regression/<slug>.test.ts` first, then fix. Never delete or skip a regression test to go green. Details: `docs/testing.md`.
- Run targeted tests for what you touched, then `lint` + `typecheck` before finishing.
- Realtime goes through the `Realtime` interface only and must pass its contract tests (`docs/adr/0003-realtime.md`).
- UI data goes through `ApiClient` only; never fetch from components directly (`docs/adr/0005-frontend-data.md`).
- A decision that changes architecture gets an ADR in `docs/adr/` and a row in `docs/README.md`.
- Unsure about a library API (Next 16, dnd-kit, TanStack Query, better-intl, Better Auth, Axum, sqlx, rmcp)? Check installed docs or Context7, not memory.
- Open decisions live in `docs/open-questions.md`. Do not decide them silently in code.
- Language: code, comments, commits, docs and PRs in English. GitHub issues in Brazilian Portuguese (pt-BR).
- Commits: Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`…), one logical change per commit, never one giant commit.
