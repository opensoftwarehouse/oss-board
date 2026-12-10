// The mock reimplements the Rust API's rules, and the demo, e2e runs and most
// unit tests only ever meet the mock. This reads the numbers straight from the
// Rust source, so a limit changed on one side fails here instead of drifting.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryPersistence, MockApi, RESERVED_SLUGS } from "./mock";
import { createSeed } from "./seed";
import { ATTACHMENT_MAX_BYTES, ATTACHMENT_MAX_COUNT, TEXT_MAX } from "./types";

const rust = (file: string) =>
  readFileSync(join(__dirname, "../../../../../crates/api/src", file), "utf8");

/** The value of `const NAME: type = value;` in a Rust file, as a number. */
function constant(source: string, name: string) {
  const found = source.match(new RegExp(`const ${name}: \\w+ = ([^;]+);`));
  if (!found?.[1]) throw new Error(`no const ${name}`);
  // only literals, `_` separators and products like 5 * 1024 * 1024
  return found[1]
    .replaceAll("_", "")
    .split("*")
    .reduce((n, part) => n * Number(part.trim()), 1);
}

describe("the mock and the Rust API agree on", () => {
  it("text limits", () => {
    const routes = rust("routes/mod.rs");
    expect(TEXT_MAX).toEqual({
      name: constant(routes, "NAME_MAX"),
      label: constant(routes, "LABEL_MAX"),
      title: constant(routes, "TITLE_MAX"),
      description: constant(routes, "DESCRIPTION_MAX"),
    });
  });

  it("image limits", () => {
    const attachments = rust("routes/attachments.rs");
    expect(ATTACHMENT_MAX_BYTES).toBe(constant(attachments, "MAX_BYTES"));
    expect(ATTACHMENT_MAX_COUNT).toBe(constant(attachments, "MAX_PER_TASK"));
  });

  it("reserved workspace slugs", () => {
    const found = rust("routes/workspaces.rs").match(
      /const RESERVED_SLUGS: &\[&str\] = &\[([^\]]*)\];/,
    );
    const slugs = [...(found?.[1] ?? "").matchAll(/"([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect([...RESERVED_SLUGS].sort()).toEqual(slugs.sort());
  });

  // Regression: the mock answered 403 where the API answers 404 (access.rs),
  // so code tested against the mock handled a status the API never sends.
  // Found in an audit on 2026-12-10.
  it("a non-member gets 404, not 403", async () => {
    const persistence = new MemoryPersistence();
    persistence.write({ ...createSeed(), meId: "u_stranger" });
    const api = new MockApi({ latencyMs: 0, persistence });
    await expect(
      api.createLabel("w_oss", { name: "x", color: "red" }),
    ).rejects.toMatchObject({
      status: 404,
    });
    expect(rust("access.rs")).toContain(
      'ApiError::not_found("Workspace not found")',
    );
  });
});
