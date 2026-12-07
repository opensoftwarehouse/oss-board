# 0015 — Dither surfaces, label hues and the coss sidebar

- Status: Accepted · 2026-12-07
- Supersedes: ADR 0014 item 6 (the particle mark on login) and ADR 0013's card spotlight

## Context

ADR 0014 copied the particle mark from oss-house's `brand2` branch. oss-house `main` has since replaced it: its own plan (`design/refs/brand2-plan.md`) calls the mark faint noise that reads as static. The replacement is a procedural dither engine: seeded scenes (orbit, signal, mesh, topo, build) drawn on a low-res canvas through a Bayer threshold, shown pixelated, with the crisp snake on top. The owner saw the app next to the new landing and found it legacy. Besides that, every label had the same grey, and the sidebar was a stack of bordered sections.

## Decision

1. **The dither engine is the app's imagery.** `src/components/scene/` copies oss-house's `src/app/brand2/scene` (engine, `DitherScene`, `HeroMark`, `Snake`). The one change is the dot colour: it comes from CSS (`--dither-ink`, `--dither-accent` as `r g b`), so the light theme can flip it. Changes to the engine land in oss-house first.
2. **Where it shows.**
   - Login is the landing's hero: a masked line reveal, then the lead, CTA and fine print in a short stagger; `HeroMark` on the right resolves out of a blur. A task-card chip sits inline in the headline, and every 2.8s the demo agent's cursor taps it and the next task completes (the id blurs over and the check pops). Enter anywhere on the page continues, since the product is keyboard-first.
   - A faint field (16% opacity, 10fps, topo, mesh and signal) runs behind the board lanes.
   - Settings pages carry a strip of the field in their title band.
   - The task panel opens on a generated landscape: farm, industry, cosmos, mountains, coast or desert (`scene/landscapes.ts`, app-only, not in oss-house). The id picks the scene and its variation, so a task always opens on the same picture. The panel is a floating rounded card like the inset shell, with properties as soft rows instead of a ruled table.
   - Hovering a card mounts one small canvas with an ink dither glow under the pointer. It replaces ADR 0013's yellow spotlight, and only the hovered card has one.
3. **Labels carry a named hue.** `Label.color` is one of nine names (`gray`, `red`, `orange`, `yellow`, `green`, `teal`, `blue`, `violet`, `pink`), not a hex. Each theme sets one lightness and chroma for every hue, so no label shouts louder than another. The API gains `POST /workspaces/:id/labels` and `PATCH /labels/:id` (members and up) and the events `label.created` and `label.updated`. Statuses get hues too: in progress is the signal yellow (amber in light mode), review is blue, done is green, and urgent priority is red. The yellow keeps its job as the accent for work in flight and focus.
4. **The shell uses coss's `sidebar.tsx`.** It is the inset variant: grouped Projects and Workspace links, a workspace switcher, a user menu, Cmd+B to collapse, and a sheet on mobile. Each project gets a procedural glyph (a mirrored 5×5 grid hashed from its key), so it needs no uploaded image.

## Alternatives

- **Static images or video for texture.** They weigh more, look the same on every visit, and don't follow the theme. The engine is about 400 lines and is seeded per day and per visit.
- **Hex colours on labels.** Free choice, but a hex picked on the dark ground can disappear on paper. Named hues let each theme decide how they render.
- **Hash label names to colours.** That needs no data change, but two labels can collide and nobody can choose the colour.

## Consequences

- Canvases animate (the board field, settings strips, the login hero, the card hover). As in ADR 0014, this is an exception to ADR 0012's CSS-only motion rule. Every canvas pauses off screen and on hidden tabs, and draws one still frame under reduced motion or `saveData`. The card hover doesn't mount at all under reduced motion.
- The login entrance runs about 1s. It is a page seen once per session, so it is outside the 300ms UI budget.
- The demo data version goes from 1 to 2, so a demo saved in a browser reseeds once to pick up label colours.
- coss's `SidebarMenuSkeleton` uses a random width, which breaks hydration. The shell uses a fixed-width skeleton instead.
