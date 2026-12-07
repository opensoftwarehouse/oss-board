# 0014 — The app adopts the Night identity from oss-house /brand2

- Status: Accepted · 2026-12-07 · item 6 superseded by [0015](0015-dither-surfaces-and-hues.md)
- Supersedes: the "buttons, `<kbd>` and the header stay square" clause of ADR 0013

## Context

oss-house explored a replacement for the Signal brand on its `/brand2` page (branch `brand2`, decision log in its `DESIGN.md`, 2026-12-04). The owner picked proposal B, "night": the near-black of 0.security, Geist 500 set tight, the particle mark, rounded cards with an edge, one yellow and one orange accent. Mono is reserved for code, numbers and small uppercase tags.

The app still wore Signal: square controls, mono uppercase labels everywhere and a yellow block as the primary button. Next to `/brand2` it read as a different product.

## Decision

`apps/web` moves to Night now, ahead of oss-house's `DESIGN.md` rewrite.

1. **Seeds.** The dark theme takes `/brand2`'s values: ground `oklch(0.145 0.003 285)`, ink `oklch(0.965 0.003 85)`, muted ink `oklch(0.72 0.006 285)`, focus ring in signal yellow, spark `oklch(0.78 0.16 55)`. Surfaces and hairlines still derive from the seeds; cards sit at 5% ink and edges at 11%.
2. **Dark is the default theme.** `/brand2` is dark only. The light theme stays available from the toggle and keeps its Signal seeds.
3. **Shape.** `--radius` is 10px (`/brand2`'s buttons), so the kit's primitives round with it. Avatars are round. Popups, dialogs and toasts get `/brand2`'s window shadow: a 1px edge plus a soft drop. Inline controls stay shadowless.
4. **Type.** `.display` is Geist 500 at -0.045em. `.label` becomes quiet sans. A new `.tag` holds the mono uppercase voice, used for task labels, role chips and the "sample data" marker. Ids, counts, dates and keys stay mono (`.num`).
5. **Buttons.** `.btn` is sans. `.btn-primary` is an ink fill, replacing `.btn-brand`'s yellow block. `.btn-line` is a raised card with an edge. Yellow is an accent (focus, the done check, the workspace badge, the drag spotlight), not a button fill.
6. **Login is `/brand2`'s first viewport.** A two-tone headline sits on the left and the particle mark on the right. `particle-mark.tsx` is copied from oss-house. Like `DESIGN.md`, it is changed there first and copied here.

## Alternatives

- **Wait for oss-house to rewrite `DESIGN.md`.** It stays blocked on whether `/brand2` replaces its home page, an open question there. The app does not need that answer to look like the brand its owner picked.
- **Restyle the board only.** This leaves the login, the first screen a visitor sees, on the old brand.

## Consequences

- `apps/web/DESIGN.md` still describes Signal until oss-house rewrites its own and it is synced here. Until then, `globals.css` and this ADR are the source for Night.
- The light theme is not tuned for Night. If it stays, it needs its own pass.
- The particle mark is a canvas that redraws every frame while it is on screen. This is an exception to ADR 0012's "only `transform`/`opacity`" rule, which covers CSS motion. The mark stops when it scrolls out of view and draws once, still, under `prefers-reduced-motion`. It is kept identical to oss-house's copy, so any tuning (for example a lower particle cap on small screens) happens there first.
- The yellow "sample data" tag is yellow only in the dark theme. On the light ground it would sit near 1.3:1, so there it uses ink.
