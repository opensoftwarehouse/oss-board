# 0020 — Turborepo runs the tasks of every package, Rust included

- Status: Accepted · 2026-12-07
- Revisits: the Turborepo alternative in ADR 0001

## Context

ADR 0001 called Turborepo overkill for one app. With `crates/api` in the repo, every task (lint, typecheck, test, build, dev) now has a JS and a Rust side, and we want one command per task, cached, with CI and local runs alike.

## Decision

- Turborepo, pinned as a root dev dependency, with bun workspaces `apps/*` and `crates/*`. Root scripts are `turbo run <task>`; `--filter=@oss/<name>` narrows them.
- **Rust joins through a `package.json`** in `crates/api` whose scripts call cargo (`lint` = fmt + clippy, `typecheck` = `cargo check`, `test` = `cargo test`). This is Turborepo's documented pattern for other languages. Its native Cargo support is still behind an experimental flag, so we wait for it to be stable.
- A root Cargo workspace (`Cargo.toml`, `members = ["crates/*"]`) keeps one `Cargo.lock` and one `target/`. `crates/api/turbo.json` adds the root `Cargo.toml` and `Cargo.lock` to the inputs, so a dependency bump invalidates the cache.
- Strict env mode stays on. Rust tasks list what they read (`DATABASE_URL`, `DATA_KEYS`…) as `passThroughEnv`.
- `bun run dev` runs only the web demo, which needs no backend (ADR 0012). `bun run dev:all` adds the API.

## Consequences

- An unchanged package is a cache hit: a docs-only PR skips cargo and vitest locally.
- Cargo keeps its own incremental cache in `target/`. Turborepo caches only the logs of Rust lint and typecheck; `build` and `test` always run, because the binary lives outside the package and the tests depend on a live Postgres.
- CI runs one job per package with `--filter`, so the web job needs no Rust toolchain and the API job gets a Postgres service.

## Alternatives

| Option | Why not |
| --- | --- |
| Plain bun scripts (ADR 0001) | Works, but no cache and every new package needs root scripts by hand. |
| Turborepo's experimental Cargo support | Fewer files, but an experimental flag in the build of every PR. Revisit when stable. |
| Nx | More features and plugins than two packages need. |
