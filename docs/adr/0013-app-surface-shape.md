# 0013 — The board is softer than the brand site

- Status: Accepted · 2026-10-21

## Context

`apps/web/DESIGN.md` (synced from oss-house) is written for the marketing site: square everywhere, no drop shadows, hairline-ruled rows. Applied to the board it reads like a spreadsheet: cards are rows split by hairlines, nothing lifts when grabbed, and finishing a task has no feedback. The particle mark, the brand's one moment of life, never shows up in the app.

## Decision

Inside the app surface (`src/components/board`), the Signal system gets an **app layer** with three deviations. Everything else in DESIGN.md still holds: one fill colour (signal yellow), the two voices (Geist / Geist Mono), seeded colours, flat tone for in-flow surfaces.

1. **Shape.** Columns are lanes (`rounded-lane`, 16px, 3% ink tint) separated by gaps, not a 1px grid. Cards are tiles (`rounded-card`, 12px, 1px edge at 13% ink) separated by gaps. Both radii are their own tokens because the kit's `--radius` stays near-square for everything else. Labels and the card avatar are pills. Buttons, `<kbd>` and the header stay square: the brand's signature lives there.
2. **Elevation only for what floats.** A card being dragged lifts: scale 1.03, rotate 1.5°, and a soft drop shadow. In-flow surfaces stay flat. The shadow sits on a pseudo-element and animates its `opacity`, so ADR 0012's `transform`/`opacity` rule holds.
3. **Juice.** A signal-tinted spotlight follows the pointer over a card (a fixed-size circle moved with `transform`, faded with `opacity`). A card dropped into Done by pointer pops a yellow check (scale keyframe under 300 ms). The check shows from the task's status, not the column it is hovering, so it appears only once the drop lands.

All three keep ADR 0012's rules: under 300 ms, ease tokens, hover gated by a fine pointer, nothing on keyboard-triggered moves (keyboard drag and the status shortcuts get no lift and no pop), and none of it under `prefers-reduced-motion`.

The brand site and DESIGN.md are unchanged. If the app layer proves itself, it moves into oss-house as a documented sub-system and is synced back.

## Alternatives

- **Change DESIGN.md in oss-house first.** Rounds the site too, which still wants the editorial square look. Rejected for now.
- **Keep the board square, add only motion.** A lifted square row with a shadow still reads as a table row. Rejected.
- **Use dnd-kit's `DragOverlay` for the lift.** The Feedback plugin already moves the real element; an overlay would duplicate the card and its drop animation. The lift is applied to an inner surface instead, since the plugin owns the outer element's `transform` and `translate`.

## Consequences

- `task-card.tsx` has an outer drag element and an inner surface; styling goes on the surface.
- `BoardSkeleton` follows the new geometry so nothing shifts when data loads.
- The board carries `data-drag-input` (`pointer` or `keyboard`) for the length of a drag, so CSS skips the lift for keyboard drags and a key pressed mid-drag does not change it.
