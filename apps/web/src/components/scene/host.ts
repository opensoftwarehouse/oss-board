"use client";

// The page side of scene.worker.ts: one worker for every dither canvas on
// the page, created on first use. A canvas can hand its control to the
// worker only once, so a remount of the same element (React StrictMode,
// a fast re-render, a page Next kept hidden in an <Activity>) keeps its worker
// entry instead of transferring again.

import type { SceneSpec, ToWorker } from "./protocol";

let worker: Worker | null = null;
let nextId = 1;
const live = new Map<number, HTMLCanvasElement>();
const byCanvas = new WeakMap<
  HTMLCanvasElement,
  { id: number; drop?: ReturnType<typeof setTimeout> }
>();

function send(message: ToWorker, transfer?: Transferable[]) {
  worker?.postMessage(message, transfer ?? []);
}

/** A dot colour from a CSS variable written as "r g b", packed
 *  little-endian RGBA as ImageData expects. */
export function cssColour(el: Element, name: string, fallback: number) {
  const v = getComputedStyle(el).getPropertyValue(name).trim().split(/\s+/);
  if (v.length !== 3) return fallback;
  return ((255 << 24) | (+v[2] << 16) | (+v[1] << 8) | +v[0]) >>> 0;
}
const colours = (el: Element) => ({
  ink: cssColour(el, "--dither-ink", 0xffa39c9a),
  accent: cssColour(el, "--dither-accent", 0xff04d4ff),
});

// The theme is a class on <html> (next-themes). One observer re-reads the
// colours for every live canvas when it flips: no per-frame style reads.
function watchTheme() {
  new MutationObserver(() => {
    for (const [id, canvas] of live)
      send({ type: "colors", id, ...colours(canvas) });
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-scheme"],
  });
}

export const supported = () =>
  typeof Worker !== "undefined" &&
  "transferControlToOffscreen" in HTMLCanvasElement.prototype;

export type SceneHandle = {
  size(width: number, height: number): void;
  run(on: boolean): void;
  pointer(x: number | null, y?: number): void;
  dispose(): void;
};

export function mountScene(
  canvas: HTMLCanvasElement,
  spec: SceneSpec,
  options: { cell: number; fps: number; t0: number; still: boolean },
): SceneHandle {
  if (!worker) {
    worker = new Worker(new URL("./scene.worker.ts", import.meta.url), {
      type: "module",
    });
    watchTheme();
  }
  const { width, height } = canvas.getBoundingClientRect();
  let entry = byCanvas.get(canvas);
  if (entry) {
    // same element back within the grace period: keep its worker entry
    clearTimeout(entry.drop);
    send({ type: "size", id: entry.id, width, height });
  } else {
    entry = { id: nextId++ };
    byCanvas.set(canvas, entry);
    const offscreen = canvas.transferControlToOffscreen();
    send(
      {
        type: "add",
        id: entry.id,
        canvas: offscreen,
        spec,
        ...options,
        width,
        height,
        ...colours(canvas),
      },
      [offscreen],
    );
  }
  const { id } = entry;
  live.set(id, canvas);
  return {
    size: (w, h) => send({ type: "size", id, width: w, height: h }),
    run: (on) => send({ type: "run", id, on }),
    pointer: (x, y = 0) =>
      send(
        x === null
          ? { type: "pointer", id, x: null }
          : { type: "pointer", id, x, y },
      ),
    dispose: () => {
      send({ type: "run", id, on: false });
      live.delete(id);
      const current = byCanvas.get(canvas);
      if (!current) return;
      const dropWhenGone = () => {
        // Still in the document: a hidden page that can come back, and its
        // canvas cannot be transferred twice. Check again later. The cost:
        // the worker keeps one paused canvas per page Next keeps hidden,
        // which Next itself bounds.
        if (canvas.isConnected) {
          current.drop = setTimeout(dropWhenGone, 5000);
          return;
        }
        byCanvas.delete(canvas);
        send({ type: "remove", id });
      };
      // a second dispose without a mount must not leave the first timer running
      clearTimeout(current.drop);
      current.drop = setTimeout(dropWhenGone, 1000);
    },
  };
}
