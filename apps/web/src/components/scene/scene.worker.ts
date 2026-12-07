// Renders every dither canvas off the main thread. One worker per page holds
// all of them; each paints on its own timer at its own fps, only while the
// page says it is visible. Pure engine code runs here unchanged.

import { BAYER4, BAYER8, createField, type Field } from "./engine";
import { LANDS, type Land } from "./landscapes";
import type { SceneSpec, ToWorker } from "./protocol";

const REACH = 120; // css px around the pointer that lift the dots

type Entry = {
  ctx: OffscreenCanvasRenderingContext2D;
  spec: SceneSpec;
  cell: number;
  fps: number;
  still: boolean;
  t: number;
  cols: number;
  rows: number;
  image: ImageData | null;
  buf: Uint32Array | null;
  field: Field | null;
  land: Land | null;
  ink: number;
  accent: number;
  glow: { x: number; y: number } | null;
  running: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  last: number;
};

const entries = new Map<number, Entry>();

function resize(e: Entry, width: number, height: number) {
  const cols = Math.max(8, Math.round(width / e.cell));
  const rows = Math.max(8, Math.round(height / e.cell));
  if (cols === e.cols && rows === e.rows && e.image) return;
  e.cols = cols;
  e.rows = rows;
  e.ctx.canvas.width = cols;
  e.ctx.canvas.height = rows;
  e.image = e.ctx.createImageData(cols, rows);
  e.buf = new Uint32Array(e.image.data.buffer);
  if (e.spec.kind === "field")
    e.field = createField(cols, rows, e.spec.seed, e.spec.scenes, e.spec.floor);
  else e.land = LANDS[e.spec.name](e.spec.seed, cols / rows);
}

function paintLand(e: Entry, land: Land, buf: Uint32Array) {
  const { cols, rows, t, ink, accent } = e;
  for (let j = 0; j < rows; j++) {
    const v = (j + 0.5) / rows;
    for (let i = 0; i < cols; i++) {
      const u = (i + 0.5) / cols;
      const o = j * cols + i;
      if ((land.a?.(u, v, t) ?? 0) > BAYER4[j & 3][i & 3]) buf[o] = accent;
      else buf[o] = land.b(u, v, t) > BAYER8[j & 7][i & 7] ? ink : 0;
    }
  }
}

function draw(e: Entry) {
  if (!e.image || !e.buf) return;
  if (e.field) {
    const glow =
      e.glow && e.spec.kind === "field" && e.spec.interactive
        ? { x: e.glow.x / e.cell, y: e.glow.y / e.cell, r: REACH / e.cell }
        : undefined;
    e.field.paint(
      e.buf,
      e.t,
      e.ink,
      e.accent,
      glow,
      Math.max(1, Math.round(6 / e.cell)),
    );
  } else if (e.land) paintLand(e, e.land, e.buf);
  e.ctx.putImageData(e.image, 0, 0);
}

function tick(id: number) {
  const e = entries.get(id);
  if (!e?.running) return;
  const now = performance.now();
  e.t += Math.min(0.25, (now - e.last) / 1000);
  e.last = now;
  draw(e);
  // schedule from the start of this frame, so the rate holds near fps
  const spent = performance.now() - now;
  e.timer = setTimeout(() => tick(id), Math.max(0, 1000 / e.fps - spent));
}

function setRunning(id: number, on: boolean) {
  const e = entries.get(id);
  if (!e || e.still) return;
  if (on && !e.running) {
    e.running = true;
    e.last = performance.now();
    e.timer = setTimeout(() => tick(id), 1000 / e.fps);
  } else if (!on && e.running) {
    e.running = false;
    clearTimeout(e.timer);
  }
}

self.onmessage = (event: MessageEvent<ToWorker>) => {
  const m = event.data;
  switch (m.type) {
    case "add": {
      const ctx = m.canvas.getContext("2d");
      if (!ctx) return;
      const e: Entry = {
        ctx,
        spec: m.spec,
        cell: m.cell,
        fps: m.fps,
        still: m.still,
        t: m.t0,
        cols: 0,
        rows: 0,
        image: null,
        buf: null,
        field: null,
        land: null,
        ink: m.ink,
        accent: m.accent,
        glow: null,
        running: false,
        timer: undefined,
        last: 0,
      };
      entries.set(m.id, e);
      resize(e, m.width, m.height);
      draw(e);
      return;
    }
    case "size": {
      const e = entries.get(m.id);
      if (!e) return;
      resize(e, m.width, m.height);
      draw(e);
      return;
    }
    case "run":
      setRunning(m.id, m.on);
      return;
    case "pointer": {
      const e = entries.get(m.id);
      if (e) e.glow = m.x === null ? null : { x: m.x, y: m.y };
      return;
    }
    case "colors": {
      const e = entries.get(m.id);
      if (!e) return;
      e.ink = m.ink;
      e.accent = m.accent;
      // a still scene has no next frame to pick the colours up
      if (!e.running) draw(e);
      return;
    }
    case "remove": {
      const e = entries.get(m.id);
      if (e) clearTimeout(e.timer);
      entries.delete(m.id);
      return;
    }
  }
};
