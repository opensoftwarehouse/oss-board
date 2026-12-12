# 0026 — The landing page lives at `/`, around the app's own board

- Status: Proposed · 2026-12-11, revised 2026-12-12
- Builds on: ADR 0012 (backend-free demo, motion rules), ADR 0014 (Night identity), ADR 0016 (demo agents), ADR 0025 (the forming composer)

## Context

`/` only redirected to `/login`, so the product had no page that explains itself. The owner asked for a landing page with the structure of Linear, Notion and Cursor, no yellow, and a board people can touch. It was prototyped as a standalone artifact first (four rounds), then built here. A first version (hero tabs, a pinned story, a changelog) read as generic to the owner, so the page was rebuilt around moves taken from Air, Linear and Cursor, found on Mobbin.

## Decision

1. **`/` is the landing page**, for the demo and the API build alike. Its calls to action go to the demo (`/oss-house/oss`) in the demo build and to `/login` in the API build. `/login` stays as it is.
2. **Every board on the page is the app's board.** `EmbeddedBoard` (`components/board/board-page.tsx`) is `BoardPage` with its open task in local state, not `?task=`, and its shortcuts listening on the board itself, so they only act while focus is inside it and the page keeps its arrows and letters. `agents={false}` hides the simulated agents whatever the visitor saved. No iframes: the app forbids being framed.
3. **The boards run on demos of their own.** The hero uses `createIsolatedDemoServices()`: the mock, seeded fresh in memory, with no latency, no `localStorage` and no BroadcastChannel. The realtime section shows the board twice, "You" and "Your teammate", on `createIsolatedDemoPair()`: two clients that share one in-memory database and hear each other over a `MemoryBus`, the way two tabs hear each other in the demo. A pill between them listens on the same bus and names each change. Nothing a visitor does reaches their saved demo or other tabs.
4. **The sections, each after one reference's actual move:** the board laid back in perspective under the headline, flat and usable after "Try the real board" (Linear); a manifesto that reads itself as you scroll (Air); the stack, four layers (keyboard, optimistic board, realtime, agents) that part and light up as you scroll; the keyboard; the twin boards; the agents over a product shot with an activity feed of what they did; a closing call to action and a footer whose wordmark is a dot grid lit only near the pointer (Air's finale, without the motion).
5. **Copy is in `components/landing/t.ts`, both locales.** Every claim is checked against an ADR or the code. The agent feed is marked as simulated in the demo.
6. **The look is the landing's own and uses only the app's tokens**, so the light theme works without a second pass. Controls are pills and nothing is filled with yellow. This departs from ADR 0014's 10px buttons on purpose. It stays inside `components/landing`; `DESIGN.md` is synced from oss-house and is not touched.
7. **Motion** is `transform` and `opacity` only, none on keyboard-triggered UI, and none under `prefers-reduced-motion`. The scroll-driven pieces (manifesto, stack, the hero's swing to flat) run longer than the app's 300 ms on purpose: they follow the scroll or a single click, not typing.

## Alternatives

- **A screenshot or video of the board.** Goes stale with every UI change and cannot be touched.
- **A separate demo board written for the page.** Two boards to keep in step, and the one on the landing would not be the product.
- **The saved demo for the hero.** A visitor who left every card in Done would open the demo to a drifted board.

## Consequences

- `BoardPage` is split in two (`BoardPage`, `EmbeddedBoard`) over one `BoardView`; the keyboard listener is attached to `document` or to the board root depending on that.
- An embedded board gets no realtime sync from the app shell; the twin boards call `useRealtimeSync` for their project themselves.
- Three boards mount on one page. They load after hydration and hold their own query caches.
- Open, not decided here: the product name (open question 6; the page uses the logo and "OSS"), the look itself (a landing with pills and a glow next to a square-ish app), a redirect for people who are already signed in on the API build, and an Open Graph image.
