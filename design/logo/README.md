# Planet mark

The symbol of the OSS board: a sphere shaded only by the app's Bayer 4×4 dither (`apps/web/src/components/scene/engine.ts`), with a yellow moon. It is the board's background turned into a body. The product name is still open (`docs/open-questions.md` #6). Until it is picked, the lockups set the working name `oss` in pixel letters drawn on the mark's grid.

![The mark](board/mark.png)
![The mark in use](board/in-use.png)

## Files

| Path | Use |
| --- | --- |
| `svg/mark-night.svg` | Default. On dark grounds |
| `svg/mark-paper.svg` | On light grounds |
| `svg/mark-black.svg`, `svg/mark-white.svg` | One colour: print, stamps, embroidery |
| `svg/lockup-night.svg`, `svg/lockup-paper.svg` | Mark + pixel wordmark (`oss`), for the README and headers |
| `svg/mark-small-*.svg` | 16×16 cut for 16–47 px |
| `svg/favicon.svg` | Browser tab icon. Follows the browser's light or dark theme |
| `svg/app-icon.svg`, `svg/app-icon-maskable.svg` | Desktop and PWA icons, on Night |
| `png/` | `favicon.ico` (16, 32, 48), PNG icons, `site.webmanifest`, 1024 px marks |
| `planet.py`, `build.py` | Source. `python3 build.py` rewrites `svg/` |

The PNGs were rendered from `svg/` with Playwright's Chromium. Re-render them after changing the source.

## Construction

- **Master grid: 24×24 cells.** Sphere centre (10.5, 13.5), radius 9.6, lit from the upper left. Brightness goes through the Bayer threshold. The lit cap is solid, one dithered band crosses the terminator, and a sparse rim closes the circle on the dark side. The moon is a 3×3 block at (20, 2).
- **Small cut: 16×16 cells.** The same drawing redrawn for the grid, not scaled down, so at 16, 32 and 48 px every cell is a whole number of pixels.
- Always render with `shape-rendering="crispEdges"`, or `image-rendering: pixelated` for PNGs. A smoothed edge turns the dither into grey.

## Colour

| Name | Hex | OKLCH (from `globals.css`) | Role |
| --- | --- | --- | --- |
| Night | `#0A0A0B` | 0.145 0.003 285 | Ground |
| Ink | `#F4F3F1` | 0.965 0.003 85 | Planet on Night |
| Signal | `#FFD404` | 0.88 0.18 94 | Moon on Night |
| Paper | `#F6F6F4` | 0.973 0.003 106 | Light ground |
| Paper ink | `#121212` | 0.18 0 0 | Planet on Paper |
| Amber | `#CD8412` | app `--dither-accent` (light) | Moon on Paper |

The moon is the only coloured part, as in the app, where yellow marks work in flight. On Paper the moon is amber, because yellow disappears on off-white. That is the same swap the dither scenes make. Amber on Paper is 2.8:1, a little under the 3:1 guideline for graphics. Do not shrink the moon below its drawn size on light grounds.

## Use

- **Clear space:** 4 cells of the grid the mark is drawn on, on every side.
- **Sizes:** use the 16×16 cut from 16 to 47 px and the master from 48 px up. Below 16 px, use no mark.
- **Grounds:** Night or Paper, or a flat colour with at least the same contrast. Never place it on photos or on the animated dither field. Dither on dither turns into noise.
- **Don't:** smooth or blur the pixels, rotate it, recolour the planet, add a second accent, re-shade it with a gradient, put the moon anywhere else, or outline the sphere.

## `<head>`

```html
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<meta name="theme-color" content="#0A0A0B">
```

## Open

- The pixel wordmark spells the working name. Redraw it when the product is named (`GLYPHS` in `build.py`).
- Trademark: no search has been done. Run one before public use.
