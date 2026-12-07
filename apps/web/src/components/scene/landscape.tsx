"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import type { LandscapeName } from "./landscapes";
import { useWorkerScene } from "./use-worker-scene";
import "./scene.css";

/**
 * One procedural landscape, dithered in the scene worker and scaled up
 * crisp. Give it a `key` per scene: the scene is fixed for the canvas's life.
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
  // a few seconds in, so moving parts are mid-motion on the first frame
  useWorkerScene(ref, () => ({ kind: "land", name, seed }), {
    cell,
    fps,
    t0: 4,
    stillT: 4,
  });
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn("dither-scene", className)}
      data-mask="none"
    />
  );
}
