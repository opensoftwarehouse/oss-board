# crates/api

Rust API: Axum + sqlx on Postgres. Plan and phases: `docs/backend-plan.md`. Decisions: ADRs 0002, 0003, 0007, 0008, 0018, 0019.

## Run it

```
docker compose up -d                      # Postgres 18 on 127.0.0.1:55432
cp crates/api/.env.example crates/api/.env
# fill DATA_KEYS: echo "dev:$(openssl rand -base64 32)"
cp apps/web/.env.example apps/web/.env.local   # NEXT_PUBLIC_DATA_SOURCE=api, a GitHub OAuth app
bun run --filter=@oss/web auth:migrate    # Better Auth's own tables
bun run dev:all                           # web :3000 + api :3001
```

Signed-in requests carry a Better Auth JWT; `src/auth.rs` verifies it against the web app's `/api/auth/jwks` (plain HTTP on the same host). Tests sign their own tokens with a fixed key (`tests/common/mod.rs`).

Debug builds read `crates/api/.env` themselves (dotenvy), from any working directory; variables already set win. Release builds ignore the file.

## Where things live

| Path | What |
| --- | --- |
| `src/lib.rs` | `AppState`, `pool()` and `router()`; tests build the app from here |
| `src/main.rs` | `.env` in debug, tracing, config, serve, graceful shutdown |
| `src/config.rs` | every env var, read once at startup |
| `src/error.rs` | `ApiError` → `{ status, code, message }` |
| `src/crypto.rs` | AES-256-GCM column encryption with key rotation (ADR 0019) |
| `src/auth.rs` | JWT verification against the JWKS, `CurrentUser` extractor |
| `migrations/` | sqlx migrations, applied at boot and in every `#[sqlx::test]` |
| `tests/` | HTTP tests through `router()`; `#[sqlx::test]` gives each test its own database |

## Rules

- Errors leave through `ApiError`. Never send database errors or internals to the client; log them.
- Free text gets a cap (`fits` and the `*_MAX` constants in `src/routes/mod.rs`), mirrored by `TEXT_MAX` in the web app; `apps/web/src/lib/api/rust-parity.test.ts` fails when they differ.
- A check that decides a write (a role, a count) reads inside the write's transaction with `FOR UPDATE`, never before it: see `lock_for_change` in `routes/members.rs`.
- Secrets never travel in a URL path we log; the trace span redacts `/invites/{token}/accept` (`loggable` in `lib.rs`).
- Private fields (ADR 0019) are encrypted with `Keyring` and an AAD naming the column and row, e.g. `tasks.description:<id>`.
- Check the installed crate source (`~/.cargo/registry/src`) or docs.rs for the exact version in `Cargo.lock`: axum 0.8, sqlx 0.9 and aes-gcm 0.11 differ from older examples.
- The first `sqlx::query!` macro needs a database at compile time: set up `SQLX_OFFLINE` with a committed `.sqlx/` (`cargo sqlx prepare`) so lint, typecheck and CI keep building without one.
- Timeouts answer 503 with an empty body, outside the `ApiError` shape. Fine until the web app reads them; then map it.
- `bun run lint --filter=@oss/api` (fmt + clippy with `-D warnings`) and `bun run test --filter=@oss/api` before finishing.
