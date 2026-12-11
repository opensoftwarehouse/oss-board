"use client";

import { useEffect, useRef } from "react";
import { BAYER4, noise } from "@/components/scene/engine";
import { cssColour } from "@/components/scene/host";

const CELL = 3; // css px per dot, as the card hover
const FPS = 12;
// The rim stays this many dots thick, so the empty mold reads as an outline
const RIM = 2.5;

/**
 * The composer's body: a card mold drawn in ordered dither. At a low
 * `density` only the rim shows; as the draft fills in, dots condense inside
 * until it reads as a card. Density changes ease over a few frames, the
 * same canvas exception as the board field (ADR 0015); under reduced motion
 * every change lands at once and nothing drifts.
 */
export function ComposerDither({ density }: { density: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const target = useRef(density);
  const redraw = useRef<(() => void) | null>(null);
  target.current = density;

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let cols = 0;
    let rows = 0;
    let image = ctx.createImageData(1, 1);
    let buf = new Uint32Array(image.data.buffer);
    let d = target.current;
    let t = 0;
    let last = performance.now();
    let raf = 0;
    // ink-coloured, so it reads white on the night ground and dark in light
    const ink = cssColour(canvas, "--card-dither", 0xffffffff);

    const size = () => {
      const { width, height } = canvas.getBoundingClientRect();
      cols = Math.max(1, Math.ceil(width / CELL));
      rows = Math.max(1, Math.ceil(height / CELL));
      canvas.width = cols;
      canvas.height = rows;
      image = ctx.createImageData(cols, rows);
      buf = new Uint32Array(image.data.buffer);
    };
    const draw = () => {
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const fromRim = Math.min(i, j, cols - 1 - i, rows - 1 - j);
          const rim = Math.max(0, 1 - fromRim / RIM);
          const drift = noise(i * 0.11 + t * 0.4, j * 0.11, 13);
          const v = rim * (0.45 + 0.5 * d) + d * (0.06 + 0.32 * drift);
          buf[j * cols + i] = v > BAYER4[j & 3][i & 3] ? ink : 0;
        }
      }
      ctx.putImageData(image, 0, 0);
    };

    size();
    draw();
    redraw.current = () => {
      if (!still) return;
      d = target.current;
      draw();
    };
    // the card grows a line when the title wraps
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            size();
            draw();
          });
    resize?.observe(canvas);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / FPS) return;
      t += (now - last) / 1000;
      last = now;
      d += (target.current - d) * 0.35;
      draw();
    };
    if (!still) raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      resize?.disconnect();
      redraw.current = null;
    };
  }, []);

  // Reduced motion has no loop to pick a new density up
  // biome-ignore lint/correctness/useExhaustiveDependencies: redraws on density only
  useEffect(() => {
    redraw.current?.();
  }, [density]);

  return <canvas ref={ref} aria-hidden className="composer-dither" />;
}
