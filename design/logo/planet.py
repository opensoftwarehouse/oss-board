# The planet mark on a 16x16 grid: a sphere lit from the upper left and
# shaded only by the app's Bayer 4x4 threshold, with a yellow 2x2 moon.
# Each cell is one pixel at 16 px, so the favicon is pixel-exact.
import math, sys
B4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
th = lambda i, j: (B4[j & 3][i & 3] + 0.5) / 16

def planet(N, cx, cy, r, light, gamma=1, ambient=0, rim=0, band=(0, 1)):
    L = [v / math.hypot(*light) for v in light]
    cells = set()
    for j in range(N):
        for i in range(N):
            x, y = (i + .5 - cx) / r, (j + .5 - cy) / r
            d2 = x * x + y * y
            if d2 > 1: continue
            z = math.sqrt(1 - d2)
            lit = max(0, x * L[0] + y * L[1] + z * L[2])
            # solid lit cap, one dithered band at the terminator, dark side empty:
            # a full-range ramp leaves holes in the lit side that read as eyes
            t = min(1, max(0, (lit - band[0]) / (band[1] - band[0])))
            b = ambient + (1 - ambient) * t * t * (3 - 2 * t) ** gamma
            # a faint rim keeps the round outline on the dark side
            if rim and d2 > (1 - 1.1 / r) ** 2: b = max(b, rim)
            if b > th(i, j): cells.add((i, j))
    return cells

def svg(path, N, ink, moon, ink_fill="#000", moon_fill="#000", bg=None):
    def runs(cells, fill):
        out = []
        for j in range(N):
            i = 0
            while i < N:
                if (i, j) in cells:
                    k = i
                    while (k + 1, j) in cells: k += 1
                    out.append(f'<rect x="{i}" y="{j}" width="{k-i+1}" height="1"/>')
                    i = k + 1
                else: i += 1
        return f'<g fill="{fill}">{"".join(out)}</g>'
    back = f'<rect width="{N}" height="{N}" fill="{bg}"/>' if bg else ""
    open(path, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {N} {N}" width="256" height="256" shape-rendering="crispEdges">{back}{runs(ink - moon, ink_fill)}{runs(moon, moon_fill)}</svg>\n')

def moon(N, x, y, size):
    return {(x + a, y + b) for a in range(size) for b in range(size)}

# The master is drawn on 24x24; the small cut on 16x16 lands one cell per
# pixel at 16, 32 and 48 px, where the master's cells would blur.
MASTER = (24, dict(cx=10.5, cy=13.5, r=9.6, light=(-.6, -.6, .5), band=(0, .8), ambient=.08, rim=.3), (20, 2, 3))
SMALL = (16, dict(cx=7, cy=9, r=6.5, light=(-.6, -.6, .5), band=(0, .8), ambient=.1, rim=.3), (13, 1, 2))

def cells(spec):
    n, p, m = spec
    mo = moon(n, *m)
    return n, planet(n, **p) | mo, mo
