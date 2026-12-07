import { afterEach, describe, expect, it, vi } from "vitest";
import { mountScene } from "./host";

const posted: { type: string }[] = [];
vi.stubGlobal(
  "Worker",
  class {
    postMessage(message: { type: string }) {
      posted.push(message);
    }
  },
);

const canvas = () => {
  const el = document.createElement("canvas");
  const transfer = vi.fn(() => ({}) as OffscreenCanvas);
  Object.assign(el, { transferControlToOffscreen: transfer });
  return { el, transfer };
};
const spec = { kind: "land", name: "farm", seed: 1 } as const;
const options = { cell: 3, fps: 12, t0: 0, still: false };

afterEach(() => {
  posted.length = 0;
  vi.useRealTimers();
});

describe("mountScene", () => {
  // A canvas can be transferred once; a second call throws InvalidStateError.
  it("keeps one worker entry when the same canvas remounts (StrictMode)", () => {
    vi.useFakeTimers();
    const { el, transfer } = canvas();
    mountScene(el, spec, options).dispose();
    mountScene(el, spec, options);
    vi.advanceTimersByTime(5000);
    expect(transfer).toHaveBeenCalledTimes(1);
    expect(posted.filter((m) => m.type === "add")).toHaveLength(1);
    expect(posted.some((m) => m.type === "remove")).toBe(false);
  });

  it("removes the worker entry once the canvas stays gone", () => {
    vi.useFakeTimers();
    const { el } = canvas();
    mountScene(el, spec, options).dispose();
    vi.advanceTimersByTime(1000);
    expect(posted.at(-1)).toMatchObject({ type: "remove" });
  });
});
