import { describe, expect, it } from "vitest";
import { blankDraft, formation, isBlank, nextNumber, prune } from "./formation";

describe("formation", () => {
  it("starts at the mold's floor and reaches a solid card when complete", () => {
    expect(formation(blankDraft)).toBeCloseTo(0.15);
    expect(
      formation({
        title: "Agent cursor vanishes when the lane scrolls",
        priority: "high",
        assigneeId: "u_marina",
        labelIds: ["l_bug"],
      }),
    ).toBeCloseTo(1);
  });

  it("grows with each part of the draft, and whitespace is not a title", () => {
    const steps = [
      blankDraft,
      { ...blankDraft, title: "Fix" },
      { ...blankDraft, title: "Fix the cursor drift" },
      { ...blankDraft, title: "Fix the cursor drift", priority: "low" },
      {
        ...blankDraft,
        title: "Fix the cursor drift",
        priority: "low",
        assigneeId: "u_luan",
      },
    ] as const;
    const values = steps.map(formation);
    for (let i = 1; i < values.length; i++)
      expect(values[i]).toBeGreaterThan(values[i - 1]);
    expect(formation({ ...blankDraft, title: "    " })).toBe(
      formation(blankDraft),
    );
  });

  it("caps the title's share, so a long title alone is not a full card", () => {
    const long = formation({ ...blankDraft, title: "x".repeat(500) });
    expect(long).toBe(formation({ ...blankDraft, title: "x".repeat(24) }));
    expect(long).toBeLessThan(1);
  });
});

describe("isBlank", () => {
  it("is false once any field is set", () => {
    expect(isBlank(blankDraft)).toBe(true);
    expect(isBlank({ ...blankDraft, title: "  " })).toBe(true);
    expect(isBlank({ ...blankDraft, labelIds: ["l_bug"] })).toBe(false);
  });
});

describe("nextNumber", () => {
  it("follows the highest number, not the count", () => {
    expect(nextNumber([])).toBe(1);
    expect(nextNumber([{ number: 3 }, { number: 12 }, { number: 7 }])).toBe(13);
  });
});

describe("prune", () => {
  const labels = [{ id: "l_bug" }];
  const members = [{ userId: "u_luan" }];

  it("drops labels and people the workspace no longer has", () => {
    const d = {
      ...blankDraft,
      title: "Fix login",
      labelIds: ["l_bug", "l_gone"],
      assigneeId: "u_left",
    };
    expect(prune(d, labels, members)).toEqual({
      ...d,
      labelIds: ["l_bug"],
      assigneeId: null,
    });
  });

  it("returns the same draft when nothing is gone", () => {
    const d = { ...blankDraft, labelIds: ["l_bug"], assigneeId: "u_luan" };
    expect(prune(d, labels, members)).toBe(d);
  });
});
