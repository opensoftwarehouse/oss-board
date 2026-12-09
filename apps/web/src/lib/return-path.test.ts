import { describe, expect, it } from "vitest";
import { loginPathFor, safeReturnPath } from "./return-path";

describe("safeReturnPath", () => {
  it("keeps a same-origin path with its query", () => {
    expect(safeReturnPath("/invite/abc?x=1")).toBe("/invite/abc?x=1");
  });

  it.each([
    null,
    "",
    "invite/abc",
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "/.//evil.example",
    "/a/..//evil.example",
    "/\t/evil.example",
  ])("refuses %s", (value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it("round-trips through loginPathFor", () => {
    const login = new URL(loginPathFor("/invite/a b"), "http://x");
    expect(safeReturnPath(login.searchParams.get("next"))).toBe(
      "/invite/a%20b",
    );
  });
});
