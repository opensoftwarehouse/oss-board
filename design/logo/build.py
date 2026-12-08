# Builds every SVG of the kit from planet.py. Run: python3 build.py
import os
from planet import MASTER, SMALL, cells

NIGHT, INK, SIGNAL = "#0A0A0B", "#F4F3F1", "#FFD404"
PAPER, PAPER_INK, AMBER = "#F6F6F4", "#121212", "#CD8412"
os.makedirs("svg", exist_ok=True)

def runs(cs):
    out = []
    for j in range(max(y for _, y in cs) + 1):
        xs = sorted(x for x, y in cs if y == j)
        i = 0
        while i < len(xs):
            k = i
            while k + 1 < len(xs) and xs[k + 1] == xs[k] + 1: k += 1
            out.append(f'<rect x="{xs[i]}" y="{j}" width="{xs[k]-xs[i]+1}" height="1"/>')
            i = k + 1
    return "".join(out)

def mark(spec, ink, moon_fill, pad=0, bg=None, radius=0, title="Planet mark", extra=""):
    n, all_cells, moon = cells(spec)
    v = n + 2 * pad
    back = f'<rect width="{v}" height="{v}" rx="{radius}" fill="{bg}"/>' if bg else ""
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {v} {v}" width="256" height="256" '
            f'shape-rendering="crispEdges" role="img" aria-label="{title}"><title>{title}</title>{extra}{back}'
            f'<g transform="translate({pad} {pad})"><g class="ink" fill="{ink}">{runs(all_cells - moon)}</g>'
            f'<g class="moon" fill="{moon_fill}">{runs(moon)}</g></g></svg>\n')

files = {
    "mark-night.svg": mark(MASTER, INK, SIGNAL),          # on dark grounds
    "mark-paper.svg": mark(MASTER, PAPER_INK, AMBER),     # on light grounds
    "mark-black.svg": mark(MASTER, "#000", "#000"),
    "mark-white.svg": mark(MASTER, "#FFF", "#FFF"),
    "mark-small-night.svg": mark(SMALL, INK, SIGNAL),
    "mark-small-paper.svg": mark(SMALL, PAPER_INK, AMBER),
    # app icon: the mark on Night with 4 cells of air; OS masks round the corners
    "app-icon.svg": mark(MASTER, INK, SIGNAL, pad=4, bg=NIGHT),
    # maskable: the mark inside the 80% safe zone
    "app-icon-maskable.svg": mark(MASTER, INK, SIGNAL, pad=8, bg=NIGHT),
    # tile used for the PNG/ICO favicons, small cut on Night with rounded corners
    "favicon-tile.svg": mark(SMALL, INK, SIGNAL, bg=NIGHT, radius=3),
    # SVG favicon follows the browser theme, so it holds on light and dark tabs
    "favicon.svg": mark(SMALL, PAPER_INK, AMBER, extra=(
        f"<style>@media (prefers-color-scheme: dark){{.ink{{fill:{INK}}}.moon{{fill:{SIGNAL}}}}}</style>")),
}
# Pixel wordmark on the mark's own grid: x-height 10 cells, stems 2 cells,
# corners cut by one cell, so the letters are made of the same pixels.
GLYPHS = {
    # wider than tall, or it reads as a zero
    "o": ["..#####..", ".#######.", "##.....##", "##.....##", "##.....##",
          "##.....##", "##.....##", "##.....##", ".#######.", "..#####.."],
    "s": ["..#####.", ".######.", "##......", "##......", ".#####..",
          "..#####.", "......##", "......##", ".######.", ".#####.."],
}

def lockup(word, ink, moon_fill, title):
    n, all_cells, moon = cells(MASTER)
    letters, x = set(), n + 3
    for ch in word:
        rows = GLYPHS[ch]
        letters |= {(x + i, 9 + j) for j, r in enumerate(rows) for i, c in enumerate(r) if c == "#"}
        x += len(rows[0]) + 2
    w = x - 2
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {n}" width="{w * 10}" height="{n * 10}" '
            f'shape-rendering="crispEdges" role="img" aria-label="{title}"><title>{title}</title>'
            f'<g fill="{ink}">{runs((all_cells - moon) | letters)}</g><g fill="{moon_fill}">{runs(moon)}</g></svg>\n')

files["lockup-night.svg"] = lockup("oss", INK, SIGNAL, "oss")
files["lockup-paper.svg"] = lockup("oss", PAPER_INK, AMBER, "oss")

for name, svg in files.items():
    open(f"svg/{name}", "w").write(svg)
print("\n".join(sorted(files)))
