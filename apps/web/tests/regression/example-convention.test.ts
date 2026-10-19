// Regression test convention.
//
// One file per fixed bug, named <short-slug>.test.ts, in this folder. Start
// each file with a header like this one: what broke, how it showed up, and
// the commit or issue that fixed it. Every bug fix must add its test here and
// the test must fail without the fix.
//
// Bug: (placeholder) none. This file only shows the format.
// Symptom: n/a
// Fixed in: n/a
import { describe, expect, it } from "vitest";
import { byRank } from "@/lib/rank";

describe("regression: example-convention", () => {
  it("keeps equal ranks in a stable order", () => {
    const a = { id: "a", rank: "a0" };
    const b = { id: "b", rank: "a0" };
    expect([b, a].sort(byRank)).toEqual([a, b]);
  });
});
