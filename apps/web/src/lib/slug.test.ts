import { describe, expect, it } from "vitest";
import { isSlug, SLUG_MAX, slugify } from "./slug";

describe("slugify", () => {
  it("drops accents, case and punctuation", () => {
    expect(slugify("  Café Côté & Co.  ")).toBe("cafe-cote-co");
  });

  it("never ends in - after cutting to the limit", () => {
    const slug = slugify(`${"a".repeat(SLUG_MAX - 1)} b`);
    expect(slug).toBe("a".repeat(SLUG_MAX - 1));
    expect(isSlug(slug)).toBe(true);
  });

  it("returns empty for a name with no letters or digits", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("isSlug", () => {
  it.each(["oss", "oss-house", "2026"])("accepts %s", (s) => {
    expect(isSlug(s)).toBe(true);
  });
  it.each(["", "-oss", "OSS", "oss house", "a".repeat(SLUG_MAX + 1)])(
    "refuses %s",
    (s) => {
      expect(isSlug(s)).toBe(false);
    },
  );
});
