# 0025 — A new task forms in its column, from a dither mold

- Status: Accepted · 2026-12-11
- Builds on: ADR 0012 (motion rules), ADR 0015 (dither as imagery, the canvas exception)
- Replaces: the new task dialog of PR #12; amends ADR 0024's note on images in that dialog

## Context

PR #12 moved task creation from a one-line composer at the end of a column into a dialog with a cover, every property, a description and images. It took people off the board, and the card only showed up afterwards, finished, somewhere else. The owner wanted creation back in place, as fast as before, with the card visibly forming as it is filled in, in a way that is not the usual kanban quick-add.

Three directions were compared side by side as interactive lanes: pieces typed as tokens that land in slots (A), a dashed mold whose slots Tab fills (B), and a card condensing out of dither dots (C). The owner picked a mix of B and C.

## Decision

1. **C, the column +, the header button, the empty board and `?new=1` open one composer at the end of the column**, where the card will land (new tasks rank last). A folded column opens first. There is no dialog.
2. **The composer is a card mold drawn in ordered dither.** Empty, only its rim of dots shows. As the draft fills in, dots condense inside, and the card's surface and edge come in with them (`formation()` in `lib/board/formation.ts`: the title carries most of it, each property the rest). The id it will most likely get (the next number, as the optimistic create guesses it) sits faint in the corner until there is a title.
3. **Tab walks title, priority, assignee and labels in a loop.** Each slot is a dashed outline until set; focusing it opens its picker under the card, which takes keys: 0–4 or arrows for priority, arrows or a first letter for the assignee, arrows and Space for labels. A click works too. Board shortcuts ignore keys inside the composer (`[data-board-composer]`).
4. **Enter creates and the mold stays** for the next task. The card appears at once (optimistic) and the draft empties; if the create fails, the toast says so and the words come back, unless a new draft was already started. Shift+Enter creates and opens the task's panel, where the description and images go. Esc or a press elsewhere puts the composer away and keeps the draft for the next C.

## Motion

ADR 0012 keeps keyboard-triggered UI still. The composer's DOM follows it: slots, the surface and the edge change instantly, with no transition. Only the dither canvas eases toward its new density over a few frames and drifts slowly while open, under the same exception ADR 0015 gives the board field and the card hover. Under `prefers-reduced-motion` it draws one still frame per change.

## Alternatives

- **Keep the dialog.** Every field at once, images before the task exists. It hid the board and the forming, which was the point.
- **Tokens in the title (`!high @marina #bug`).** The fastest, and the recommendation at the time; the owner preferred slots that need no syntax.
- **Dither alone, with tokens.** The most striking, but density does not say what is missing; the slots from B do.

## Consequences

- Images can no longer be attached before a task exists. ADR 0024's "in the new task dialog, images stay in the browser until the task exists" no longer applies; Shift+Enter lands in the panel, which takes pastes and drops.
- Description is no longer set at creation, for the same reason.
- `apps/web/DESIGN.md` is synced from oss-house and has no decision log here; this ADR is the record.
