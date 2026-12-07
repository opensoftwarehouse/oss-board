"use client";

import { useEffect, useRef } from "react";
import { BAYER4, noise, pack } from "@/components/scene/engine";

const CELL = 3; // css px per dot
const REACH = 110; // px of glow around the pointer
const FPS = 20;

/**
 * The card hover: a patch of ordered dither under the pointer, drifting with
 * slow noise, in the landing's dot language. Mounted only on the hovered card,
 * so one small canvas exists at a time. Dot colour is `--card-dither`, ink-
 * coloured, so it reads white on the night ground and dark in light.
 */
export function CardDither({ x, y }: { x: number; y: number }) {
  const ref = useRef<HTMLCanvasElement>(null);

  // x/y only seed the first frame; later moves come from the listener
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    const card = canvas?.closest<HTMLElement>("[data-task-card]");
    if (!canvas || !ctx || !card) return;

    const { width, height } = canvas.getBoundingClientRect();
    const cols = Math.max(1, Math.ceil(width / CELL));
    const rows = Math.max(1, Math.ceil(height / CELL));
    canvas.width = cols;
    canvas.height = rows;
    const image = ctx.createImageData(cols, rows);
    const buf = new Uint32Array(image.data.buffer);
    const rgb = getComputedStyle(canvas)
      .getPropertyValue("--card-dither")
      .trim()
      .split(/\s+/)
      .map(Number);
    const ink = pack(rgb[0] ?? 255, rgb[1] ?? 255, rgb[2] ?? 255);
    const reach = REACH / CELL;

    let px = x / CELL;
    let py = y / CELL;
    let t = 0;
    let last = performance.now();
    let raf = 0;

    const draw = () => {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const d = Math.hypot(i - px, j - py) / reach;
          let v = 0;
          if (d < 1) {
            const glow = (1 - d) ** 1.7;
            v = glow * (0.35 + 0.5 * noise(i * 0.09 + t * 0.5, j * 0.09, 7));
          }
          buf[j * cols + i] = v > BAYER4[j & 3][i & 3] ? ink : 0;
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS) return;
      t += (now - last) / 1000;
      last = now;
      draw();
    };
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      px = (e.clientX - r.left) / CELL;
      py = (e.clientY - r.top) / CELL;
    };

    draw();
    raf = requestAnimationFrame(tick);
    card.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      card.removeEventListener("pointermove", move);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="card-dither" />;
}
