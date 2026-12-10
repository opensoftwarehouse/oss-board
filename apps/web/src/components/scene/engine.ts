// Procedural dither engine. A scene is a pure function of (x, y, t) on a
// normalised grid (y runs 0..1, x runs 0..aspect), turned into dots by a Bayer
// threshold. Scenes are seeded, never random per frame, so a resize or a
// repaint draws the same picture. No DOM in here.

export type SceneName = "orbit" | "signal" | "mesh" | "topo" | "build";

export type Scene = {
  /** per-frame precompute (node positions, links) */
  frame?(t: number): void;
  /** brightness 0..1; `lt` is the time since this scene took the stage */
  b(x: number, y: number, t: number, lt: number): number;
  /** signal-yellow mask 0..1, kept to a few cells */
  a?(x: number, y: number, t: number, lt: number): number;
};

const TAU = Math.PI * 2;
const fract = (v: number) => v - Math.floor(v);
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (v: number) => {
  const k = clamp(v);
  return k * k * (3 - 2 * k);
};

function mix(h: number, v: number) {
  let k = Math.imul(h ^ (v | 0), 0x85ebca6b);
  k ^= k >>> 13;
  k = Math.imul(k, 0xc2b2ae35);
  return k ^ (k >>> 16);
}

/**
 * A value in [0, 1) from up to four integers. Fixed arity, not `...n`: a rest
 * parameter allocates an array per call, and scenes call this several times
 * per cell, per frame, which kept the worker's garbage collector busy.
 */
function hash(a: number, b?: number, c?: number, d?: number) {
  let h = mix(0x9e3779b9, a);
  if (b !== undefined) h = mix(h, b);
  if (c !== undefined) h = mix(h, c);
  if (d !== undefined) h = mix(h, d);
  return (h >>> 0) / 4294967296;
}

function noise(x: number, y: number, s: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy, s);
  const b = hash(ix + 1, iy, s);
  const c = hash(ix, iy + 1, s);
  const d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** distance from p to the segment a-b, and how far along it p projects */
function seg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
) {
  const dx = bx - ax;
  const dy = by - ay;
  const k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
}

// Bayer matrices as thresholds in (0, 1), built the recursive way.
function bayer(n: number) {
  let m = [[0]];
  for (let size = 1; size < n; size *= 2) {
    const next: number[][] = [];
    for (let y = 0; y < size * 2; y++) {
      next.push([]);
      for (let x = 0; x < size * 2; x++) {
        const q = [
          [0, 2],
          [3, 1],
        ][y >= size ? 1 : 0][x >= size ? 1 : 0];
        next[y].push(4 * m[y % size][x % size] + q);
      }
    }
    m = next;
  }
  return m.map((r) => r.map((v) => (v + 0.5) / (n * n)));
}
export const BAYER4 = bayer(4);
export const BAYER8 = bayer(8);

type Make = (seed: number, aspect: number) => Scene;

// A sonar: dotted rings, a sweep (period 18s, tail 2.5 rad) and yellow blips
// that live ~9s, ramp in fast and dither away. A blip depends only on t, so
// frame() places the live ones once; b and a only measure distances to them
// (recomputing all 11 for every pixel made this scene ~8x slower).
const orbit: Make = (seed, aspect) => {
  const cx = aspect / 2;
  const blips = 11;
  const blip = (i: number, t: number) => {
    const shifted = t + hash(i, seed) * 14;
    const cycle = Math.floor(shifted / 14);
    const age = shifted - cycle * 14;
    const v = age / 9;
    const k = hash(i, cycle, seed);
    const ang = hash(cycle, i, seed + 1) * TAU;
    const r = 0.17 + k * 0.28;
    return {
      v,
      x: cx + Math.cos(ang) * r,
      y: 0.5 + Math.sin(ang) * r,
      power: v < 0 || v > 1 ? 0 : v < 0.03 ? v / 0.03 : (1 - v) ** 1.4,
    };
  };
  let live: ReturnType<typeof blip>[] = [];
  let head = 0;
  return {
    frame(t) {
      head = ((t / 18) % 1) * TAU;
      live = [];
      for (let i = 0; i < blips; i++) {
        const p = blip(i, t);
        if (p.power > 0) live.push(p);
      }
    },
    b(x, y) {
      const dx = x - cx;
      const dy = y - 0.5;
      const r = Math.hypot(dx, dy);
      const fall = clamp(1 - r / 0.5) ** 0.7;
      const behind = (((head - Math.atan2(dy, dx)) % TAU) + TAU) % TAU;
      const sweep = clamp(1 - behind / 2.5) ** 1.9 * 0.85 * fall;
      let v = sweep;
      if (behind < 0.035) v = Math.max(v, 0.95 * fall);
      const ring = Math.abs(fract(r / 0.1) - 0.5) * 0.1;
      if (ring > 0.04) v = Math.max(v, 0.5 * fall);
      for (const p of live) {
        if (
          Math.abs(Math.hypot(x - p.x, y - p.y) - (0.012 + p.v * 0.05)) < 0.004
        )
          v = Math.max(v, 0.9 * p.power);
      }
      return v * smooth((r - 0.1) / 0.06);
    },
    a(x, y) {
      let m = 0;
      for (const p of live)
        if (Math.hypot(x - p.x, y - p.y) < 0.014) m = Math.max(m, p.power);
      return m;
    },
  };
};

// Three waveforms, summed sines whose amplitude breathes with slow noise. A
// wave's height depends on x and t only, so each column is computed once a
// frame and reused down the column; the pulse is placed once a frame.
const signal: Make = (seed, aspect) => {
  const lines = [0.3, 0.5, 0.7].map((y, i) => ({
    y,
    f: [
      6 + hash(i, seed) * 3,
      11 + hash(i, seed + 1) * 4,
      19 + hash(i, seed + 2) * 6,
    ],
    s: [0.9, -1.4, 2.1].map((v, j) => v * (0.6 + hash(i, j, seed))),
    ph: hash(i, seed + 3) * TAU,
  }));
  const wave = (l: (typeof lines)[number], x: number, t: number) => {
    const amp = 0.04 + 0.075 * noise(t * 0.18 + l.ph, l.y * 9, seed);
    let w = 0;
    for (let k = 0; k < 3; k++)
      w +=
        Math.sin((x / aspect) * l.f[k] + t * l.s[k] + l.ph * (k + 1)) /
        (k + 1.6);
    return l.y + w * amp;
  };
  // x -> the three wave heights at that column, this frame
  const columns = new Map<number, number[]>();
  let pulse = { x: 0, y: 0 };
  return {
    frame(t) {
      columns.clear();
      const px = ((t * 0.07) % 1.2) * aspect - 0.1 * aspect;
      pulse = { x: px, y: wave(lines[1], px, t) };
    },
    b(x, y, t) {
      let heights = columns.get(x);
      if (!heights) {
        heights = lines.map((l) => wave(l, x, t));
        columns.set(x, heights);
      }
      let v = 0;
      for (const h of heights) {
        const d = Math.abs(y - h);
        v = Math.max(
          v,
          clamp(1 - d / 0.03) ** 1.2 * 0.95,
          y > h && d < 0.09 ? 0.16 : 0,
        );
      }
      return v;
    },
    a(x, y) {
      return Math.hypot(x - pulse.x, y - pulse.y) < 0.018 ? 1 : 0;
    },
  };
};

// Drifting nodes, links under a radius, one pulse running a link. The middle
// stays empty: this is the "no server in the middle" scene.
const mesh: Make = (seed, aspect) => {
  const n = 8 + Math.floor(hash(seed, 7) * 7);
  const nodes = Array.from({ length: n }, (_, i) => {
    let x = hash(i, seed, 1) * aspect;
    let y = hash(i, seed, 2);
    const d = Math.hypot(x - aspect / 2, y - 0.5);
    if (d < 0.2) {
      x = aspect / 2 + ((x - aspect / 2) / (d || 1)) * 0.28;
      y = 0.5 + ((y - 0.5) / (d || 1)) * 0.28;
    }
    return {
      x,
      y,
      p: hash(i, seed, 3) * TAU,
      s: 0.12 + hash(i, seed, 4) * 0.2,
      px: x,
      py: y,
    };
  });
  let links: [number, number][] = [];
  let pulse = { ax: 0, ay: 0, bx: 0, by: 0, k: 0 };
  let rowY = Number.NaN;
  let rowNodes: typeof nodes = [];
  let rowLinks: [number, number][] = [];
  return {
    frame(t) {
      rowY = Number.NaN;
      for (const o of nodes) {
        o.px = o.x + Math.sin(t * o.s + o.p) * 0.06;
        o.py = o.y + Math.cos(t * o.s * 0.8 + o.p) * 0.06;
      }
      links = [];
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          if (
            Math.hypot(nodes[i].px - nodes[j].px, nodes[i].py - nodes[j].py) <
            0.4
          )
            links.push([i, j]);
      const cycle = Math.floor(t / 1.6);
      const [a, b] = links[Math.floor(hash(cycle, seed) * links.length)] ?? [
        0, 1,
      ];
      pulse = {
        ax: nodes[a].px,
        ay: nodes[a].py,
        bx: nodes[b].px,
        by: nodes[b].py,
        k: fract(t / 1.6),
      };
    },
    b(x, y) {
      // Pixels arrive row by row: keep only the nodes and links that can
      // touch this row, so most of the frame skips the distance maths.
      if (y !== rowY) {
        rowY = y;
        rowNodes = nodes.filter((o) => Math.abs(y - o.py) < 0.022);
        rowLinks = links.filter(([i, j]) => {
          const a = nodes[i].py;
          const b = nodes[j].py;
          return y > Math.min(a, b) - 0.0045 && y < Math.max(a, b) + 0.0045;
        });
      }
      let v = 0;
      for (const o of rowNodes)
        if (Math.hypot(x - o.px, y - o.py) < 0.022) v = 1;
      for (const [i, j] of rowLinks)
        if (
          seg(x, y, nodes[i].px, nodes[i].py, nodes[j].px, nodes[j].py) < 0.0045
        )
          v = Math.max(v, 0.6);
      return v;
    },
    a(x, y) {
      const px = pulse.ax + (pulse.bx - pulse.ax) * pulse.k;
      const py = pulse.ay + (pulse.by - pulse.ay) * pulse.k;
      return Math.hypot(x - px, y - py) < 0.016 ? 1 : 0;
    },
  };
};

// Contour bands of slow value noise.
const topo: Make = (seed) => ({
  b(x, y, t) {
    const n =
      noise(x * 2.4 + t * 0.03, y * 2.4 - t * 0.02, seed) * 0.7 +
      noise(x * 5, y * 5 + t * 0.02, seed + 1) * 0.3;
    return fract(n * 6) < 0.09 ? 0.92 : 0.1 * n;
  },
});

// An isometric house rising out of the ground in dots. Faces are projected
// once; the door and window are found by inverting the wall plane.
const build: Make = (_seed, aspect) => {
  const k = 0.3;
  const c = Math.cos(Math.PI / 6);
  const L = 1.2;
  const W = 0.9;
  const H = 0.8;
  const HR = 1.25;
  const ox = aspect / 2 - ((L - W) / 2) * c * k;
  const oy = 0.5;
  const P = (X: number, Y: number, Z: number): [number, number] => [
    ox + (X - Z) * c * k,
    oy + ((X + Z) * 0.5 - Y) * k - 0.02,
  ];
  const faces = [
    [P(0, 0, W), P(L, 0, W), P(L, H, W), P(0, H, W)],
    [P(L, 0, W), P(L, 0, 0), P(L, H, 0), P(L, HR, W / 2), P(L, H, W)],
    [P(0, H, W), P(L, H, W), P(L, HR, W / 2), P(0, HR, W / 2)],
  ];
  const tone = [0.3, 0.52, 0.8];
  const inside = (poly: [number, number][], x: number, y: number) => {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i];
      const [bx, by] = poly[(i + 1) % poly.length];
      const cr = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (cr !== 0) {
        if (s && Math.sign(cr) !== s) return false;
        s = Math.sign(cr);
      }
    }
    return true;
  };
  // wall plane Z=W: world X and Y under a screen point
  const wall = (x: number, y: number) => {
    const X = (x - ox) / (c * k) + W;
    return { X, Y: (X + W) * 0.5 - (y - oy + 0.02) / k };
  };
  const top = P(0, HR, W / 2)[1];
  const base = P(L, 0, W)[1];
  const edge = (lt: number) => base + (top - base) * smooth(lt / 5) - 0.006;
  const open = (v: number, p: number, q: number) => v > p && v < q;
  return {
    b(x, y, _t, lt) {
      const cut = edge(lt);
      const ground =
        ((x - ox) / 0.34) ** 2 + ((y - base + 0.01) / 0.1) ** 2 < 1 ? 0.14 : 0;
      if (y < cut - 0.006) return ground;
      if (y < cut) return 0.95;
      for (let i = 0; i < faces.length; i++) {
        if (!inside(faces[i] as [number, number][], x, y)) continue;
        if (i === 0) {
          const { X, Y } = wall(x, y);
          if (open(X, 0.2, 0.42) && Y < 0.5) return 0;
          if (open(X, 0.7, 0.98) && open(Y, 0.28, 0.58)) return 0;
        }
        return tone[i];
      }
      return ground;
    },
    a(x, y, _t, lt) {
      if (lt < 4.2 || !inside(faces[0] as [number, number][], x, y)) return 0;
      const { X, Y } = wall(x, y);
      return open(X, 0.74, 0.94) && open(Y, 0.32, 0.54) ? 1 : 0;
    },
  };
};

export const SCENES: Record<SceneName, Make> = {
  orbit,
  signal,
  mesh,
  topo,
  build,
};
export const SCENE_NAMES = Object.keys(SCENES) as SceneName[];

/** hash of today's date, so every day has its own variation */
export function dailySeed() {
  const d = new Date().toISOString().slice(0, 10);
  let h = 2166136261;
  for (let i = 0; i < d.length; i++)
    h = Math.imul(h ^ d.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** today's seed xor one random per visit */
export const visitSeed = () =>
  (dailySeed() ^ Math.floor(Math.random() * 2 ** 32)) >>> 0;

export const HOLD = 9; // seconds per scene
export const FADE = 1.2; // dither-dissolve seconds

export type Field = {
  cols: number;
  rows: number;
  /** paint one frame into `buf` (little-endian RGBA, cols*rows) */
  paint(
    buf: Uint32Array,
    t: number,
    ink: number,
    accent: number,
    glow?: { x: number; y: number; r: number },
    tear?: number,
  ): void;
};

/** a field of `cols` x `rows` cells rotating through `names` */
export function createField(
  cols: number,
  rows: number,
  seed: number,
  names: SceneName[] = SCENE_NAMES,
  floor = 0,
): Field {
  const aspect = cols / rows;
  const order = [...names];
  const start = seed % order.length;
  const made = order.map((name) => SCENES[name](seed, aspect));
  const at = (k: number) => made[(start + k) % made.length];
  return {
    cols,
    rows,
    paint(buf, t, ink, accent, glow, tear = 2) {
      const k = Math.floor(t / HOLD);
      const lt = t - k * HOLD;
      const cur = at(k);
      const prev = k > 0 && made.length > 1 && lt < FADE ? at(k - 1) : null;
      const progress = prev ? lt / FADE : 1;
      cur.frame?.(t);
      prev?.frame?.(t);
      // 2-3 rows tear sideways while the scene changes
      const torn = new Map<number, number>();
      if (prev) {
        const n = 2 + Math.floor(hash(k, seed) * 2);
        const amp = Math.sin(progress * Math.PI) * tear;
        for (let i = 0; i < n; i++)
          torn.set(
            Math.floor(hash(k, i, seed) * rows),
            Math.round((hash(k, i, seed + 9) - 0.5) * 2 * amp),
          );
      }
      for (let j = 0; j < rows; j++) {
        const sh = torn.get(j) ?? 0;
        const y = (j + 0.5) / rows;
        for (let i = 0; i < cols; i++) {
          const x = (i + 0.5 + sh) / rows;
          const next = !prev || BAYER8[j & 7][i & 7] < progress;
          const s = next ? cur : (prev as Scene);
          const sl = next ? lt : lt + HOLD;
          let v = floor + s.b(x, y, t, sl);
          if (glow) {
            const d = Math.hypot(i - glow.x, j - glow.y) / glow.r;
            if (d < 1) v += 0.25 * (1 - d) ** 1.5;
          }
          const o = j * cols + i;
          if (s.a && s.a(x, y, t, sl) > BAYER4[j & 3][i & 3]) buf[o] = accent;
          else buf[o] = v > BAYER4[j & 3][i & 3] ? ink : 0;
        }
      }
    },
  };
}

// Little-endian packed RGBA, as ImageData sees it.
export const pack = (r: number, g: number, b: number, a = 255) =>
  ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

export { clamp, fract, hash, noise, smooth };
