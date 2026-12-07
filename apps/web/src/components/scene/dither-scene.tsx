"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { type SceneName, visitSeed } from "./engine";
import { useWorkerScene } from "./use-worker-scene";
import "./scene.css";

/** One low-res canvas of procedural dither, scaled up crisp.
 *  Copied from oss-house `src/app/brand2/scene`. The app's changes: the dots
 *  are drawn in a worker (scene.worker.ts) so the main thread stays free for
 *  input, and their colours follow the theme through CSS. */
export function DitherScene({
  className,
  cell = 3,
  fps = 15,
  scenes,
  mask = "radial",
  interactive = true,
  floor = 0,
}: {
  className?: string;
  /** css px per dot */
  cell?: number;
  fps?: number;
  /** scenes to rotate through; default is all of them */
  scenes?: SceneName[];
  mask?: "radial" | "none";
  /** dots near the cursor light up */
  interactive?: boolean;
  /** dots lit everywhere, 0..1: a texture under the scene */
  floor?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useWorkerScene(
    ref,
    () => ({ kind: "field", seed: visitSeed(), scenes, floor, interactive }),
    // already mid-sweep on arrival; a still frame shows a settled moment
    { cell, fps, t0: 3, stillT: 9 },
    interactive,
  );
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn("dither-scene", className)}
      data-mask={mask}
    />
  );
}
