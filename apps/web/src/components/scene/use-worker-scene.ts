"use client";

import { type RefObject, useLayoutEffect } from "react";
import { mountScene, supported } from "./host";
import type { SceneSpec } from "./protocol";

type Nav = Navigator & { connection?: { saveData?: boolean } };

/**
 * Hands a canvas to the scene worker and keeps it told: its size, whether it
 * is worth drawing (on screen, tab visible), and, for interactive fields,
 * where the pointer is. The spec is read once per mount: callers that change
 * the scene remount the canvas (a `key`).
 */
export function useWorkerScene(
  ref: RefObject<HTMLCanvasElement | null>,
  spec: () => SceneSpec,
  options: { cell: number; fps: number; t0: number; stillT: number },
  interactive = false,
) {
  const { cell, fps, t0, stillT } = options;
  // biome-ignore lint/correctness/useExhaustiveDependencies: spec is read once per mount, see above
  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas || !supported()) return;
    const still =
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !!(navigator as Nav).connection?.saveData;
    const scene = mountScene(canvas, spec(), {
      cell,
      fps,
      t0: still ? stillT : t0,
      still,
    });

    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      scene.size(width, height);
    });
    ro.observe(canvas);
    if (still) {
      return () => {
        ro.disconnect();
        scene.dispose();
      };
    }

    let onscreen = true;
    const run = () => scene.run(onscreen && !document.hidden);
    const io = new IntersectionObserver(
      ([e]) => {
        onscreen = e.isIntersecting;
        run();
      },
      { rootMargin: "64px" },
    );
    io.observe(canvas);
    document.addEventListener("visibilitychange", run);
    run();

    const move = (e: PointerEvent) => {
      if (!onscreen || document.hidden) return;
      const r = canvas.getBoundingClientRect();
      scene.pointer(e.clientX - r.left, e.clientY - r.top);
    };
    const leave = () => scene.pointer(null);
    if (interactive) {
      addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", leave);
    }
    return () => {
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", run);
      removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      scene.dispose();
    };
  }, [ref, cell, fps, t0, stillT, interactive]);
}
