# 0009 — Automated tests in CI; every bug fix ships a regression test

- Status: Accepted · 2026-10-18

## Decision

- Test layers and commands: [testing.md](../testing.md).
- CI runs lint, typecheck, unit, contract and e2e tests plus a production build on every push and PR. Red CI blocks merge.
- **Regression rule:** a bug fix is not done until a test reproduces the bug (fails before, passes after) and lives in `tests/regression/`.
- Realtime implementations must pass the shared contract (ADR 0003).

## Why

We vibe-code a lot. Generated code changes quickly and confidently; tests are what tell us it still works. A bug fixed without a test tends to come back.

## Alternatives

- Manual QA only: does not scale and forgets.
- Snapshot-heavy UI tests: brittle, pass while behaviour is wrong. We test behaviour (what the user sees and does) instead.
