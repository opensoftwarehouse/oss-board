// Bug: going back to a board threw "Cannot transfer control from a canvas
// for more than one time" and the dither field stayed blank.
// Symptom: with cacheComponents, Next keeps a left page in a hidden
// <Activity>: effects clean up but the same <canvas> stays in the DOM. Coming
// back after the 1 s grace period found no worker entry and transferred the
// canvas again.
// Fixed in: fix(web): keep a hidden page's canvas in the scene worker
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountScene } from "@/components/scene/host";

vi.stubGlobal(
  "Worker",
  class {
    postMessage() {}
  },
);

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("regression: board-canvas-transfer-twice", () => {
  it("reuses the worker entry of a canvas that stayed in the page", () => {
    vi.useFakeTimers();
    const el = document.createElement("canvas");
    let transferred = false;
    Object.assign(el, {
      transferControlToOffscreen: () => {
        if (transferred) throw new DOMException("twice", "InvalidStateError");
        transferred = true;
        return {} as OffscreenCanvas;
      },
    });
    document.body.append(el);

    mountScene(el, { kind: "land", name: "farm", seed: 1 }, opts).dispose();
    vi.advanceTimersByTime(60_000); // the page sat hidden for a minute
    expect(() =>
      mountScene(el, { kind: "land", name: "farm", seed: 1 }, opts),
    ).not.toThrow();
  });
});

const opts = { cell: 3, fps: 12, t0: 0, still: false };
