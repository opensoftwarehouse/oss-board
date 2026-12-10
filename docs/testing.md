# Testing

Goal: nothing that worked yesterday breaks today without CI going red.

## Layers

| Layer | Tool | Lives in | Covers |
| --- | --- | --- | --- |
| Unit / component | Vitest + Testing Library | next to the code, `*.test.ts(x)` | ranks, API client, cache patching, shortcuts, components |
| Contract | Vitest | `src/lib/realtime/realtime.contract.ts` | behaviour every `Realtime` implementation must have (ADR 0003) |
| End-to-end | Playwright (Chromium) | `apps/web/e2e/` | real browser flows: load board, drag, create with `C`, `Cmd+K`, two-tab sync |
| Regression | Vitest (or Playwright when the bug is a flow) | `apps/web/tests/regression/` | one file per fixed bug |
| Rust | `cargo test` against Postgres (`#[sqlx::test]`) | `crates/api/tests`, `tests/regression.rs` for fixed bugs | handlers, auth, realtime, MCP |
| Parity | Vitest | `src/lib/api/rust-parity.test.ts` | the mock and the Rust API share limits, slugs and status codes |

## Commands (repo root)

```bash
bun run test
```

```bash
bun run test:e2e
```

```bash
bun run lint
```

```bash
bun run typecheck
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, build and e2e on every push and PR. A red CI blocks merge.

## The regression rule

**Every bug fix ships with a test that fails before the fix and passes after it.**

1. Reproduce the bug in a test first. Run it, watch it fail.
2. Fix the code. Watch the test pass.
3. Put the test in `apps/web/tests/regression/<short-slug>.test.ts` (or `e2e/regression/` for a browser flow). Header comment: what broke, how to trigger it, issue/PR link.
4. Never delete or skip a regression test to make CI green. If the behaviour it guards changed on purpose, update the test in the same PR and say why.

Why: a bug that came back once will come back again. The test is the only memory the codebase has of it.
