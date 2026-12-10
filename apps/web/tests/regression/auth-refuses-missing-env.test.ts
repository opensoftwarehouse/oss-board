// @vitest-environment node
// Bug: an API-mode server with no BETTER_AUTH_URL started on
// http://localhost:3000: cookies without Secure, the wrong JWT issuer and
// audience, and GitHub credentials cast from undefined. It should refuse to
// start. Found in an audit on 2026-12-10.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("regression: auth-refuses-missing-env", () => {
  it("throws when an API-mode server lacks its auth settings", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "api");
    vi.stubEnv("BETTER_AUTH_URL", "");
    await expect(import("@/lib/auth")).rejects.toThrow(/BETTER_AUTH_URL/);
  });

  it("stops the server at boot, not at the first sign-in", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "api");
    vi.stubEnv("BETTER_AUTH_URL", "");
    const { register } = await import("@/instrumentation");
    await expect(register()).rejects.toThrow(/BETTER_AUTH_URL/);
  });

  it("still loads for a build or in development", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "api");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    vi.stubEnv("BETTER_AUTH_URL", "");
    await expect(import("@/lib/auth")).resolves.toHaveProperty("auth");
  });
});
