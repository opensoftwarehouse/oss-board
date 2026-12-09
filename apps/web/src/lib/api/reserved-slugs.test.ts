import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS } from "./mock";

describe("RESERVED_SLUGS", () => {
  // A new top-level page would shadow a workspace with the same slug; this
  // fails until the slug is reserved here and in crates/api workspaces.rs.
  it("covers every top-level route beside /[workspace]", () => {
    const app = join(__dirname, "../../app");
    const routes = readdirSync(app, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !/^[[(_]/.test(d.name))
      .map((d) => d.name);
    expect([...RESERVED_SLUGS].sort()).toEqual(expect.arrayContaining(routes));
  });
});
