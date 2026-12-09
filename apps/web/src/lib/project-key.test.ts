import { describe, expect, it } from "vitest";
import { KEY_PATTERN, keyFrom } from "./project-key";

const valid = (key: string) => new RegExp(`^${KEY_PATTERN}$`).test(key);

describe("keyFrom", () => {
  it("takes the first three letters, without accents", () => {
    expect(keyFrom("Ômega app")).toBe("OME");
  });

  it("skips leading digits, which a key cannot start with", () => {
    expect(keyFrom("2026 Roadmap")).toBe("ROA");
    expect(valid(keyFrom("2026 Roadmap"))).toBe(true);
  });

  it("can be too short to be valid, leaving the field to the user", () => {
    expect(keyFrom("X")).toBe("X");
    expect(valid("X")).toBe(false);
  });
});
