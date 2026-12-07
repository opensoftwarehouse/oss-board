"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { colour, INK, SIGNAL } from "./dither-scene";
import { BAYER4, BAYER8 } from "./engine";
import { LANDS, type LandscapeName } from "./landscapes";
import "./scene.css";

type Nav = Navigator & { connection?: { saveData?: boolean } };

/**
 * One procedural landscape on a low-res canvas, dithered and scaled up
 * crisp: the same pipeline as DitherScene, but a single scene that holds.
 * Ink and accent follow the theme through `--dither-ink` / `--dither-accent`.
 */
export function Landscape({
  name,
  seed,
  className,
  cell = 3,
  fps = 12,
}: {
  name: LandscapeName;
  seed: number;
  className?: string;
  /** css px per dot */
  cell?: number;
  fps?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !!(navigator as Nav).connection?.saveData;

    let cols = 0;
    let rows = 0;
    let image: ImageData;
    let buf: Uint32Array;
    let land = LANDS[name](seed, 1);
    // a few seconds in, so moving parts are mid-motion on the first frame
    let t = 4;
    let last = 0;
    let raf = 0;
    let onscreen = true;

    const draw = () => {
      const ink = colour(canvas, "--dither-ink", INK);
      const accent = colour(canvas, "--dither-accent", SIGNAL);
      for (let j = 0; j < rows; j++) {
        const v = (j + 0.5) / rows;
        for (let i = 0; i < cols; i++) {
          const u = (i + 0.5) / cols;
          const o = j * cols + i;
          if (land.a && land.a(u, v, t) > BAYER4[j & 3][i & 3]) buf[o] = accent;
          else buf[o] = land.b(u, v, t) > BAYER8[j & 7][i & 7] ? ink : 0;
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    const size = () => {
      const { width, height } = canvas.getBoundingClientRect();
      const c = Math.max(8, Math.round(width / cell));
      const r = Math.max(8, Math.round(height / cell));
      if (c === cols && r === rows) return;
      cols = c;
      rows = r;
      canvas.width = cols;
      canvas.height = rows;
      image = ctx.createImageData(cols, rows);
      buf = new Uint32Array(image.data.buffer);
      land = LANDS[name](seed, cols / rows);
      draw();
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    if (still) return () => ro.disconnect();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / fps) return;
      t += Math.min(0.25, (now - last) / 1000);
      last = now;
      draw();
    };
    const run = () => {
      const go = onscreen && !document.hidden;
      if (go && !raf) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else if (!go && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const io = new IntersectionObserver(([e]) => {
      onscreen = e.isIntersecting;
      run();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", run);
    run();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, [name, seed, cell, fps]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn("dither-scene", className)}
      data-mask="none"
    />
  );
}
