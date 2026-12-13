# 0026 — The landing page lives at `/`, around the app's own board

- Status: Proposed · 2026-12-11, revised 2026-12-12 (twice)
- Builds on: ADR 0012 (backend-free demo, motion rules), ADR 0014 (Night identity), ADR 0016 (demo agents), ADR 0025 (the forming composer)

## Context

`/` only redirected to `/login`, so the product had no page that explains itself. The owner asked for a landing page with the structure of Linear, Notion and Cursor, no yellow, and a board people can touch. It was prototyped as a standalone artifact first (four rounds), then built here. A first version (hero tabs, a pinned story, a changelog) read as generic to the owner, so the page was rebuilt around moves taken from Air, Linear and Cursor, found on Mobbin.

## Decision

1. **`/` is the landing page**, for the demo and the API build alike. Its calls to action go to the demo (`/oss-house/oss`) in the demo build and to `/login` in the API build. `/login` stays as it is.
2. **Every board on the page is the app's board.** `EmbeddedBoard` (`components/board/board-page.tsx`) is `BoardPage` with its open task in local state, not `?task=`, and its shortcuts listening on the board itself, so they only act while focus is inside it and the page keeps its arrows and letters. `agents={false}` hides the simulated agents whatever the visitor saved. No iframes: the app forbids being framed.
3. **The boards run on demos of their own.** The hero uses `createIsolatedDemoServices()`: the mock, seeded fresh in memory, with no latency, no `localStorage` and no BroadcastChannel. The realtime section shows the board twice, "You" and "Your teammate", on `createIsolatedDemoPair()`: two clients that share one in-memory database and hear each other over a `MemoryBus`, the way two tabs hear each other in the demo. The bus also carries presence (`MemoryPresence`), so the visitor's pointer shows on the teammate's board through the app's own cursor layer (ADR 0023), on the same card. A status line on the rule under them listens on the same bus and names each change. Nothing a visitor does reaches their saved demo or other tabs.
4. **The sections, each after one reference's actual move:** the board laid back in perspective under the headline, flat and usable after "Try the real board" (Linear); a manifesto that reads itself as you scroll (Air); the keyboard; the twin boards; the agents over a product shot beside a log of what they did; the closing call to action set large on the page, then the page's own task as the board's list draws it, closed by an agent and struck through as it comes into view, then the footer in one row over the wordmark, a dot grid lit only near the pointer and fading out at the page's foot (Bruinar's ending; Air's finale without the motion). The floating bar's mark turns compact once the page scrolls (the s's slide into the coil, only the snake is left): the oss-house header's motion, from the logo's own CSS, which also animates the mark's width.
5. **No cards: the page reads as the board.** Each section opens under a column head as the app draws it (the real `StatusIcon`), its status moving on as the page goes down: Todo, In progress, Review, Done. Figures, screens and lists sit on the page and are split by hairline rules, never boxed in panels; the only framed things are the product itself.
6. **Copy is in `components/landing/t.ts`, both locales.** Every claim is checked against an ADR or the code. The agent feed is marked as simulated in the demo.
7. **The look is the landing's own and uses only the app's tokens**, so the light theme works without a second pass. Controls are pills and nothing is filled with yellow. This departs from ADR 0014's 10px buttons on purpose. It stays inside `components/landing`; `DESIGN.md` is synced from oss-house and is not touched.
8. **Motion** is `transform` and `opacity` only, none on keyboard-triggered UI, and none under `prefers-reduced-motion`. The scroll-driven pieces (manifesto, the hero's swing to flat, the closing task's strike) run longer than the app's 300 ms on purpose: they follow the scroll or a single click, not typing.

## Alternatives

- **A screenshot or video of the board.** Goes stale with every UI change and cannot be touched.
- **A separate demo board written for the page.** Two boards to keep in step, and the one on the landing would not be the product.
- **The saved demo for the hero.** A visitor who left every card in Done would open the demo to a drifted board.

## Consequences

- `BoardPage` is split in two (`BoardPage`, `EmbeddedBoard`) over one `BoardView`; the keyboard listener is attached to `document` or to the board root depending on that.
- An embedded board gets no realtime sync from the app shell; the twin boards call `useRealtimeSync` for their project themselves.
- Three boards on one page, each with its own query cache. The hero's loads after hydration; the twins mount only as their section nears the screen (800px ahead), so they stay out of the first load. Loops that play on their own (the keyboard's shortcuts, the agent feed) stop while off screen (`use-live.ts`), and the live dots' ping is on its own layer. Measured on a production build at 4× CPU: first-load JS 493 → 362 KB gzipped, LCP 2.9 → 2.5 s, TBT 1.36 → 0.95 s, main thread at rest 29% → 14% busy at the top of the page and near 0 further down.
- Open, not decided here: the product name (open question 6; the page uses the logo and "OSS"), the look itself (a landing with pills and a glow next to a square-ish app), a redirect for people who are already signed in on the API build, and an Open Graph image.
