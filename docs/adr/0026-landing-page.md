# 0026 — The landing page lives at `/`, around the app's own board

- Status: Proposed · 2026-12-11
- Builds on: ADR 0012 (backend-free demo, motion rules), ADR 0014 (Night identity), ADR 0016 (demo agents), ADR 0025 (the forming composer)

## Context

`/` only redirected to `/login`, so the product had no page that explains itself. The owner asked for a landing page with the structure of Linear, Notion and Cursor, no yellow, and a board people can touch. It was prototyped as a standalone artifact first (four rounds), then built here.

## Decision

1. **`/` is the landing page**, for the demo and the API build alike. Its calls to action go to the demo (`/oss-house/oss`) in the demo build and to `/login` in the API build. `/login` stays as it is.
2. **The hero board is the app's board.** `EmbeddedBoard` (`components/board/board-page.tsx`) is `BoardPage` with two differences: its open task is local state, not `?task=`, and its shortcuts listen on the board itself, so they only act while focus is inside it and the page keeps its arrows and letters. It runs on `createIsolatedDemoServices()`: the same mock, seeded fresh in memory, with no latency, no `localStorage` and no BroadcastChannel. Playing with it leaves nothing in the visitor's saved demo.
3. **The hero tabs drive the board through its own keys and buttons** (`C`, typing, `Enter`, `J`, `3`, the Agents button), never through its state, so what a visitor sees is what a person can do.
4. **Copy is in `components/landing/t.ts`, both locales.** Every claim is checked against an ADR or the code (the seven MCP tools against `crates/api/src/mcp.rs`, the API steps against the README). The changelog is written by hand from the ADRs; there is no pipeline behind it, and the page says so.
5. **The look is the landing's own and uses only the app's tokens**, so the light theme works without a second pass. Controls are pills, the stages sit on a faint cool gradient, and nothing is filled with yellow. This departs from ADR 0014's 10px buttons on purpose. It stays inside `components/landing`; `DESIGN.md` is synced from oss-house and is not touched.
6. **Motion** is `transform` and `opacity` only, under 300 ms, none on keyboard-triggered UI, and none under `prefers-reduced-motion` (the entrance and the reveals resolve at once).

## Alternatives

- **A screenshot or video of the board.** Goes stale with every UI change and cannot be touched.
- **A separate demo board written for the page.** Two boards to keep in step, and the one on the landing would not be the product.
- **The saved demo for the hero.** A visitor who left every card in Done would open the demo to a drifted board.

## Consequences

- `BoardPage` is split in two (`BoardPage`, `EmbeddedBoard`) over one `BoardView`; the keyboard listener is attached to `document` or to the board root depending on that.
- Open, not decided here: the product name (open question 6; the page uses the logo and "OSS"), the look itself (a landing with pills and a glow next to a square-ish app), a redirect for people who are already signed in on the API build, and an Open Graph image.
