import { describe, expect, it } from "vitest";
import { dropRepeats } from "./sync";
import type { RealtimeEvent } from "./types";

const event = (id: string): RealtimeEvent => ({
  id,
  actorId: "u1",
  type: "demo.reset",
});

describe("dropRepeats", () => {
  it("passes each event id once", () => {
    const got: string[] = [];
    const handle = dropRepeats((e) => got.push(e.id));
    for (const id of ["a", "b", "a", "c", "b"]) handle(event(id));
    expect(got).toEqual(["a", "b", "c"]);
  });

  it("forgets the oldest ids past its limit", () => {
    const got: string[] = [];
    const handle = dropRepeats((e) => got.push(e.id), 2);
    for (const id of ["a", "b", "c", "a"]) handle(event(id));
    expect(got).toEqual(["a", "b", "c", "a"]);
  });
});
