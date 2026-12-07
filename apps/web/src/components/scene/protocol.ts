// Messages between the page and scene.worker.ts. The worker owns every
// dither canvas (via OffscreenCanvas), so the per-dot work never touches the
// main thread; the page only reports size, visibility, pointer and colours.

import type { SceneName } from "./engine";
import type { LandscapeName } from "./landscapes";

export type SceneSpec =
  | {
      kind: "field";
      seed: number;
      scenes?: SceneName[];
      floor: number;
      interactive: boolean;
    }
  | { kind: "land"; name: LandscapeName; seed: number };

export type ToWorker =
  | {
      type: "add";
      id: number;
      canvas: OffscreenCanvas;
      spec: SceneSpec;
      /** css px per dot */
      cell: number;
      fps: number;
      /** start time, so moving parts are mid-motion on the first frame */
      t0: number;
      /** draw one frame and never animate (reduced motion, saveData) */
      still: boolean;
      width: number;
      height: number;
      ink: number;
      accent: number;
    }
  | { type: "size"; id: number; width: number; height: number }
  | { type: "run"; id: number; on: boolean }
  /** canvas-local css px, or null when the pointer left */
  | { type: "pointer"; id: number; x: number; y: number }
  | { type: "pointer"; id: number; x: null }
  | { type: "colors"; id: number; ink: number; accent: number }
  | { type: "remove"; id: number };
