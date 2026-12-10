<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# apps/web

Next.js 16 frontend. A backend-free demo by default (`docs/adr/0012-frontend-first-demo.md`); `NEXT_PUBLIC_DATA_SOURCE=api` builds it against the Rust API instead (`src/lib/data-source.ts`).

## Where things live

| Path | What |
| --- | --- |
| `src/lib/api/` | `types`, `ApiClient` interface (`client.ts`), two implementations: `mock.ts` + `seed.ts` (demo) and `http.ts` (Rust API); `context.tsx` picks one. Query `hooks.ts`, realtime `cache.ts` patches, `permissions.ts`, `rust-parity.test.ts` |
| `src/lib/realtime/` | `Realtime` interface; BroadcastChannel + memory impls (demo), `websocket.ts` (API); `realtime.contract.ts`; `presence.ts` + `lan.ts` for cursors |
| `src/lib/rank.ts` | fractional-index ranks (ADR 0006) |
| `src/components/board`, `palette`, `shell`, `members` | feature UI |
| `src/components/ui/` | copied OSS House / coss primitives; restyle here, not per use |
| `src/i18n/use-t.tsx` | client `useT()` / `useLocale()`; server code imports `t` from the generated module |
| `**/t.ts` | colocated strings, `en` + `pt` both required (build fails otherwise) |
| `DESIGN.md` | brand source of truth, synced from oss-house. Edit oss-house, then copy here |
| `e2e/` | Playwright specs (prod build on :3100) |
| `tests/regression/` | one test per fixed bug |

## Rules

- Components never call `mock.ts` or `fetch` directly: use the hooks in `src/lib/api/hooks.ts`.
- A rule or limit the API enforces goes in the mock too, and the Rust side first: the demo and e2e only meet the mock. Text limits live in `TEXT_MAX` (`types.ts`) and `crates/api/src/routes/mod.rs`.
- Every mutation is optimistic with rollback; realtime events patch the cache, never refetch. Exceptions, where the event cannot carry the data: a changed description, `task.attachments`, a restored label (boards fetched while it was deleted lack it), and someone else's new invite (events leave the link out; only managers fetch it).
- Motion: only `transform`/`opacity`, ease tokens from `globals.css`, under 300 ms, none on keyboard-triggered UI, hover gated by `(hover: hover) and (pointer: fine)`, honor reduced motion. See ADR 0012.
- New user-facing string: add it to the nearest `t.ts` in both locales.
- Check `node_modules/next/dist/docs/` and `@dnd-kit/*` types before changing routing or drag-and-drop.

## Commands (from here)

```
bun run dev
bun run test            # generates i18n, then vitest
bun run test:e2e
bun run lint
bun run typecheck
```

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
