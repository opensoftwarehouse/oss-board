import { describe, expect, it } from "vitest";
import { LANDS, LANDSCAPES, pickLandscape } from "./landscapes";

describe("landscapes", () => {
  it("every scene returns finite brightness and accent across the canvas", () => {
    for (const name of LANDSCAPES) {
      const land = LANDS[name](123456, 3.2);
      for (let j = 0; j <= 20; j++)
        for (let i = 0; i <= 40; i++)
          for (const t of [0, 4, 37]) {
            const b = land.b(i / 40, j / 20, t);
            const a = land.a?.(i / 40, j / 20, t) ?? 0;
            expect(Number.isFinite(b), `${name} b`).toBe(true);
            expect(b).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(a), `${name} a`).toBe(true);
          }
    }
  });

  it("picks the same scene for the same id and reaches every scene", () => {
    expect(pickLandscape("t_oss_3")).toEqual(pickLandscape("t_oss_3"));
    const seen = new Set(
      Array.from({ length: 200 }, (_, i) => pickLandscape(`t_${i}`).name),
    );
    expect(seen.size).toBe(LANDSCAPES.length);
  });
});
