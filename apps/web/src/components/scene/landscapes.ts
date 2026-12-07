// Procedural landscapes in the dither engine's language: each is a pure
// brightness function of (u, v, t), turned into dots by a Bayer threshold.
// u runs 0..1 across, v 0..1 down; geometry that must stay round works in
// X = u * aspect. App-only (not in oss-house): they are task covers.

import { clamp, fract, hash, noise, smooth } from "./engine";

export const LANDSCAPES = [
  "farm",
  "industry",
  "cosmos",
  "mountains",
  "coast",
  "desert",
] as const;
export type LandscapeName = (typeof LANDSCAPES)[number];

export type Land = {
  /** brightness 0..1 */
  b(u: number, v: number, t: number): number;
  /** signal-yellow mask 0..1, kept to a few cells */
  a?(u: number, v: number, t: number): number;
};
type Make = (seed: number, aspect: number) => Land;

const TAU = Math.PI * 2;
const fbm = (x: number, y: number, s: number) =>
  noise(x, y, s) * 0.5 +
  noise(x * 2.1, y * 2.1, s + 1) * 0.3 +
  noise(x * 4.3, y * 4.3, s + 2) * 0.2;
/** a night sky: almost empty at the top, hazier toward the horizon */
const sky = (v: number) => 0.1 * v * v;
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

// Rolling hills, a barn, a windmill turning, furrows running to the horizon,
// clouds drifting past a low sun.
const farm: Make = (s, A) => {
  const sunX = (0.7 + hash(s, 1) * 0.2) * A;
  const sunV = 0.24 + hash(s, 2) * 0.1;
  const far = (u: number) =>
    0.56 + 0.05 * Math.sin(u * 5 + (s % 7)) + 0.06 * (noise(u * 4, 0, s) - 0.5);
  const near = (u: number) => 0.72 + 0.06 * Math.sin(u * 3.1 + 1 + (s % 5));
  const barnU = 0.12 + hash(s, 3) * 0.22;
  const millU = 0.46 + hash(s, 4) * 0.16;
  const barnW = 0.1;
  // fixed for the scene: where the windmill and the barn stand
  const millBase = far(millU);
  const hubX = millU * A;
  const hubV = millBase - 0.22;
  const barnGround = far(barnU + barnW / 2) + 0.015;
  const barnEaves = barnGround - 0.17;
  // the blade tips move with t only
  const blades = [0, 0, 0, 0, 0, 0, 0, 0];
  let bladesAt = Number.NaN;
  return {
    b(u, v, t) {
      const X = u * A;
      const ds = Math.hypot(X - sunX, v - sunV);
      if (ds < 0.09) return 0.95;
      let out = sky(v) + 0.25 * clamp(1 - ds / 0.34) ** 2;
      if (v < 0.45) {
        const c = fbm(X * 1.4 - t * 0.04, v * 5, s + 5);
        if (c > 0.6) out = Math.max(out, 0.3 + (c - 0.6) * 1.6);
      }
      // windmill on the far ridge
      if (Math.abs(X - hubX) < 0.007 && v > hubV && v < millBase) return 0.75;
      if (t !== bladesAt) {
        bladesAt = t;
        for (let k = 0; k < 4; k++) {
          const a = t * 0.8 + (k * TAU) / 4;
          blades[k * 2] = hubX + Math.cos(a) * 0.11;
          blades[k * 2 + 1] = hubV + Math.sin(a) * 0.11;
        }
      }
      // a blade is 0.11 long, so nothing past 0.12 of the hub can touch one
      if (Math.abs(X - hubX) < 0.12 && Math.abs(v - hubV) < 0.12)
        for (let k = 0; k < 4; k++)
          if (seg(X, v, hubX, hubV, blades[k * 2], blades[k * 2 + 1]) < 0.008)
            return 0.88;
      // the barn: walls, a pitched roof, a dark door
      const bx = (u - barnU) / barnW;
      if (bx >= 0 && bx <= 1) {
        const ground = barnGround;
        const eaves = barnEaves;
        const ridge = eaves - 0.09 * (1 - Math.abs(bx - 0.5) * 2);
        if (v > ridge && v < ground) {
          if (v > eaves + 0.06 && Math.abs(bx - 0.5) < 0.15) return 0;
          if (v < eaves) return 0.92;
          // plank lines on the walls
          return fract(bx * 8) < 0.2 ? 0.75 : 0.42;
        }
      }
      // hills: a low fill with a bright rim, so the shape reads as a line
      const f = far(u);
      if (v > f)
        out = v - f < 0.008 ? 0.85 : 0.1 + 0.08 * noise(X * 12, v * 24, s + 6);
      // furrows converge on a point above the horizon
      const n = near(u);
      if (v > n) {
        const depth = v - n;
        if (depth < 0.008) return 0.9;
        const row = fract(((u - 0.5) / (depth + 0.07)) * 0.85 + s * 0.13);
        out = (row < 0.36 ? 0.55 : 0.05) * (0.6 + depth * 1.8);
      }
      return out;
    },
    a(u, v) {
      return Math.hypot(u * A - sunX, v - sunV) < 0.09 ? 1 : 0;
    },
  };
};

// A skyline of works: sawtooth roofs, lit windows, chimneys pouring smoke
// that drifts off with the wind, a railway along the ground.
const industry: Make = (s, A) => {
  const W = 0.055;
  const ground = 0.9;
  const top = (k: number) => ground - 0.12 - 0.38 * hash(k, s);
  const stacks = [0, 1, 2].map((i) => {
    const u = 0.12 + i * 0.3 + hash(i, s, 9) * 0.14;
    const k = Math.floor(u / W);
    return { x: u * A, k, top: top(k) - 0.16 - hash(i, s, 8) * 0.12 };
  });
  /** a window's light 0..1 under (u, v), or -1 outside any window */
  const window = (u: number, v: number) => {
    const k = Math.floor(u / W);
    const tp = top(k);
    if (v <= tp + 0.02 || v >= ground) return -1;
    const col = Math.floor((u / W) * 4);
    const row = Math.floor((v - tp) / 0.035);
    const wx = fract((u / W) * 4);
    const wy = fract((v - tp) / 0.035);
    if (wx < 0.3 || wx > 0.7 || wy < 0.3 || wy > 0.7) return -1;
    return hash(k, col, row, s);
  };
  return {
    b(u, v, t) {
      const X = u * A;
      let out = sky(v) + 0.06 * fbm(X * 2 + t * 0.02, v * 3, s);
      for (const c of stacks) {
        if (v < c.top) {
          const rise = c.top - v;
          const drift = rise * 0.9 + 0.02 * Math.sin(t * 0.7 + rise * 9);
          const d = Math.abs(X - c.x - drift) / (0.012 + rise * 0.28);
          if (d < 1) {
            const puff = fbm(X * 9 - t * 0.5, v * 9 + t * 0.7, s + 3);
            out = Math.max(out, (1 - d) * puff * 1.15 * clamp(1 - rise / 0.55));
          }
        }
        if (Math.abs(X - c.x) < 0.013 && v >= c.top && v < top(c.k) + 0.01)
          return fract(v * 40) < 0.18 ? 0.95 : 0.7;
      }
      if (v >= ground)
        return Math.abs(v - ground - 0.035) < 0.004 ? 0.75 : 0.16;
      const k = Math.floor(u / W);
      const tp = top(k);
      if (v > tp) {
        const lit = window(u, v);
        if (lit >= 0) return lit > 0.55 ? 0.95 : 0.04;
        if (v - tp < 0.008) return 0.85;
        return 0.18 + 0.14 * hash(k, s, 2);
      }
      // sawtooth roofs on about half the buildings
      if (hash(k, s, 5) > 0.5 && v > tp - 0.035 * fract((u / W) * 3))
        return 0.32;
      return out;
    },
    a(u, v, t) {
      const lit = window(u, v);
      return lit > 0.93 && Math.sin(t * 0.6 + lit * 50) > -0.2 ? 1 : 0;
    },
  };
};

// A ringed gas giant lit from the upper left, a nebula, twinkling stars and a
// shooting star every few seconds.
const cosmos: Make = (s, A) => {
  const px = (0.22 + hash(s, 1) * 0.22) * A;
  const pv = 0.72 + hash(s, 3) * 0.08;
  const pr = 0.46;
  const tilt = -0.4 + hash(s, 2) * 0.25;
  const cr = Math.cos(tilt);
  const sr = Math.sin(tilt);
  const G = 0.045;
  /** a star's brightness at X, v, and whether it is one of the rare gold ones */
  const star = (X: number, v: number, t: number) => {
    const ci = Math.floor(X / G);
    const cj = Math.floor(v / G);
    const h = hash(ci, cj, s);
    if (h < 0.72) return { b: 0, gold: false };
    const sx = (ci + hash(ci, cj, s + 1)) * G;
    const sy = (cj + hash(ci, cj, s + 2)) * G;
    const d = Math.hypot(X - sx, v - sy);
    if (d > 0.006 + (h > 0.95 ? 0.006 : 0)) return { b: 0, gold: false };
    return {
      b: 0.55 + 0.45 * Math.sin(t * (1 + h * 3) + h * 40),
      gold: h > 0.993,
    };
  };
  return {
    b(u, v, t) {
      const X = u * A;
      const dx = (X - px) / pr;
      const dy = (v - pv) / pr;
      const rx = dx * cr + dy * sr;
      const ry = (-dx * sr + dy * cr) / 0.26;
      const rr = Math.hypot(rx, ry);
      const ring = rr > 1.35 && rr < 1.85 && fract(rr * 6) > 0.25;
      const d2 = dx * dx + dy * dy;
      if (d2 < 1) {
        // the ring's near half crosses in front of the planet
        if (ring && ry > 0) return 0.78;
        const nz = Math.sqrt(1 - d2);
        const lit = clamp(dx * -0.55 + dy * -0.45 + nz * 0.7);
        const band = 0.12 * Math.sin(dy * 14 + noise(dx * 3, dy * 3, s) * 4);
        return clamp(0.06 + lit * 0.85 + band);
      }
      if (ring) return 0.6;
      let out =
        0.02 +
        0.22 * smooth((fbm(X * 1.5 + t * 0.01, v * 2, s + 4) - 0.45) / 0.35);
      out = Math.max(out, star(X, v, t).b);
      const cycle = Math.floor(t / 7);
      const phase = fract(t / 7);
      if (phase < 0.18) {
        const k = phase / 0.18;
        const hx = hash(cycle, s) * A * 0.7 + k * 0.5;
        const hy = 0.05 + hash(cycle, s, 1) * 0.25 + k * 0.18;
        if (seg(X, v, hx - 0.16, hy - 0.058, hx, hy) < 0.004) {
          const along = 1 - Math.hypot(X - hx, v - hy) / 0.17;
          out = Math.max(out, clamp(along) * (1 - k * 0.3));
        }
      }
      return out;
    },
    a(u, v, t) {
      return star(u * A, v, t).gold ? 1 : 0;
    },
  };
};

// Three ranges fading into haze, snow on the far peaks, a moon, and a lake
// that mirrors it all with a slow ripple.
const mountains: Make = (s, A) => {
  const lake = 0.74;
  const moonX = (0.72 + hash(s, 1) * 0.18) * A;
  const moonV = 0.18 + hash(s, 2) * 0.06;
  const ridge = (X: number, i: number) => {
    const n = 1 - Math.abs(noise(X * (1.1 + i * 0.7), i * 5, s + i) * 2 - 1);
    const n2 = noise(X * (4 + i), i, s + 10 + i);
    return (
      [0.58, 0.65, 0.71][i] - [0.32, 0.18, 0.1][i] * (n * 0.85 + n2 * 0.25)
    );
  };
  const above = (X: number, v: number, t: number) => {
    const dm = Math.hypot(X - moonX, v - moonV);
    if (dm < 0.065) return 0.95;
    let out = sky(v) + 0.2 * clamp(1 - dm / 0.3) ** 2;
    const fog = 0.1 * fbm(X * 2 + t * 0.03, v * 6, s + 7);
    const r2 = ridge(X, 2);
    const r1 = ridge(X, 1);
    const r0 = ridge(X, 0);
    // each range: a rim of light along the crest, haze behind
    if (v > r2)
      return v - r2 < 0.007 ? 0.7 : 0.06 + 0.05 * noise(X * 20, v * 30, s);
    if (v > r1) return v - r1 < 0.007 ? 0.8 : 0.1 + fog * 0.5;
    if (v > r0) {
      if (v - r0 < 0.007) return 0.95;
      // snow on the highest peaks
      return v - r0 < 0.05 && r0 < 0.38 ? 0.45 : 0.13 + fog * 0.5;
    }
    out += v > 0.4 ? fog : 0;
    return out;
  };
  return {
    b(u, v, t) {
      const X = u * A;
      if (v <= lake) return above(X, v, t);
      const ripple = 0.006 * Math.sin(v * 90 + t * 1.6);
      const mirrored = above(X + ripple, 2 * lake - v, t) * 0.55;
      const glint = noise(X * 30, v * 80 + t, s) > 0.82 ? 0.25 : 0;
      return clamp(mirrored + glint);
    },
    a(u, v) {
      return v < lake && Math.hypot(u * A - moonX, v - moonV) < 0.065 ? 1 : 0;
    },
  };
};

// Night at the coast: a striped lighthouse on a cliff sweeping its beam over
// a moving sea, the moon's path glittering on the water.
const coast: Make = (s, A) => {
  const horizon = 0.58;
  const lx = (0.12 + hash(s, 1) * 0.06) * A;
  const cliff = (X: number) => 0.44 + 0.08 * noise(X * 6, 0, s) + X * 0.05;
  const base = cliff(lx);
  const ly = base - 0.32;
  const moonX = (0.62 + hash(s, 2) * 0.25) * A;
  const edge = (v: number) => (0.26 + 0.06 * noise(v * 8, 3, s)) * A;
  return {
    b(u, v, t) {
      const X = u * A;
      const dm = Math.hypot(X - moonX, v - 0.2);
      if (dm < 0.055) return 0.95;
      let out = sky(v) + 0.16 * clamp(1 - dm / 0.25) ** 2;
      const g = 0.05;
      const ci = Math.floor(X / g);
      const cj = Math.floor(v / g);
      if (v < horizon && hash(ci, cj, s) > 0.86) {
        const sx = (ci + hash(ci, cj, s + 1)) * g;
        const sy = (cj + hash(ci, cj, s + 2)) * g;
        if (Math.hypot(X - sx, v - sy) < 0.005) out = 0.7;
      }
      // the beam turns: its reach shrinks to nothing as it faces away
      const c = Math.cos(t * 0.8);
      const dx = X - lx;
      const reach = 1.6 * A * Math.abs(c);
      if (Math.sign(dx) === Math.sign(c) && Math.abs(dx) < reach) {
        const spread = 0.015 + Math.abs(dx) * 0.1;
        if (Math.abs(v - ly) < spread)
          out = Math.max(out, 0.42 * (1 - Math.abs(dx) / reach) + out);
      }
      if (v > horizon) {
        const z = v - horizon;
        const row = fract(0.8 / (z + 0.03) - t * 0.25);
        const w =
          Math.sin((X * 14) / (1 + z * 8) + t * 1.4 + row * 4) * 0.5 + 0.5;
        out = row < 0.16 && w > 0.35 ? 0.35 + z * 0.9 : 0.08 + z * 0.15;
        if (
          Math.abs(X - moonX) < 0.015 + z * 0.22 &&
          noise(X * 60, v * 90 + t * 2, s) > 0.68
        )
          out = 0.85;
      }
      // the cliff and the tower on it
      if (X < edge(v) && v > cliff(X))
        out = fract(v * 18 + noise(X * 6, v * 6, s)) < 0.2 ? 0.45 : 0.22;
      const half = 0.022 + (v - ly) * 0.07;
      if (v > ly && v < base && Math.abs(X - lx) < half)
        return fract((v - ly) * 22) < 0.5 ? 0.92 : 0.35;
      if (Math.hypot(X - lx, v - ly + 0.016) < 0.022) return 0.95;
      return out;
    },
    a(u, v) {
      return Math.hypot(u * A - lx, v - ly + 0.016) < 0.022 ? 1 : 0;
    },
  };
};

// Dunes under a striped setting sun, saguaros in silhouette, the air
// shimmering above the sand.
const desert: Make = (s, A) => {
  const sunX = (0.35 + hash(s, 1) * 0.35) * A;
  const sunV = 0.46;
  const sr = 0.17;
  const dune = (X: number, i: number) =>
    [0.6, 0.7, 0.82][i] +
    [0.05, 0.06, 0.05][i] * Math.sin(X * [3, 4.4, 6][i] + hash(i, s) * TAU) +
    0.02 * (noise(X * 3, i, s + i) - 0.5);
  const slope = (X: number, i: number) => dune(X + 0.01, i) - dune(X - 0.01, i);
  const cactusX = (0.15 + hash(s, 4) * 0.7) * A;
  // the cactus stands still: its ground is fixed for the scene
  const ct = dune(cactusX, 2);
  return {
    b(u, v, t) {
      let X = u * A;
      // heat shimmer just above the far dunes
      X += 0.004 * Math.sin(v * 70 + t * 3) * smooth((v - 0.45) / 0.15);
      // a saguaro in silhouette: trunk and two arms
      const cx = X - cactusX;
      if (
        (Math.abs(cx) < 0.013 && v > ct - 0.17 && v < ct + 0.01) ||
        (cx > -0.045 && cx < -0.013 && Math.abs(v - (ct - 0.085)) < 0.009) ||
        (cx > -0.045 && cx < -0.031 && v > ct - 0.135 && v < ct - 0.08) ||
        (cx > 0.013 && cx < 0.04 && Math.abs(v - (ct - 0.06)) < 0.009) ||
        (cx > 0.026 && cx < 0.04 && v > ct - 0.11 && v < ct - 0.055)
      )
        return 0;
      for (let i = 2; i >= 0; i--) {
        const top = dune(X, i);
        if (v > top) {
          if (v - top < 0.007) return 0.9;
          const lit = slope(X, i) < 0 ? 0.2 : -0.06;
          const rip = fract((v - top) * 40 + X * 3) < 0.14 ? 0.18 : 0;
          return clamp([0.1, 0.16, 0.22][i] + lit + rip);
        }
      }
      const d = Math.hypot(X - sunX, v - sunV) / sr;
      if (d < 1) {
        // the classic sunset cut: below the middle, gaps thicken downward
        const k = (v - sunV) / sr;
        if (k > 0 && fract(k * 6) < k * 0.6) return sky(v);
        return 0.95;
      }
      return sky(v) + 0.22 * clamp(1 - d / 2.4) ** 2;
    },
    a(u, v) {
      const X = u * A;
      const k = (v - sunV) / sr;
      const cut = k > 0 && fract(k * 6) < k * 0.6;
      return Math.hypot(X - sunX, v - sunV) < sr && v < dune(X, 0) && !cut
        ? 1
        : 0;
    },
  };
};

export const LANDS: Record<LandscapeName, Make> = {
  farm,
  industry,
  cosmos,
  mountains,
  coast,
  desert,
};

/** A stable landscape and variation for any id: same task, same picture. */
export function pickLandscape(id: string): {
  name: LandscapeName;
  seed: number;
} {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++)
    h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  const seed = h >>> 0;
  return { name: LANDSCAPES[seed % LANDSCAPES.length], seed: seed >>> 3 };
}
