// @vitest-environment node
// Bug: Better Auth read the client IP from X-Forwarded-For with no proxy
// list. Behind a reverse proxy that appends to the header every request had
// two addresses, so no IP resolved and all sign-ins shared one rate-limit
// bucket (anyone could lock everyone out); reachable directly, a client
// picked its own IP and skipped the limit. Found in an audit on 2026-12-12.
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("regression: rate-limit-trusts-only-named-proxies", () => {
  it("walks X-Forwarded-For past the proxies in TRUSTED_PROXIES", async () => {
    vi.stubEnv("TRUSTED_PROXIES", "127.0.0.1, 10.0.0.0/24");
    const { auth } = await import("@/lib/auth");
    expect(auth.options.advanced?.ipAddress?.trustedProxies).toEqual([
      "127.0.0.1",
      "10.0.0.0/24",
    ]);
  });

  it("trusts no proxy unless told to", async () => {
    vi.stubEnv("TRUSTED_PROXIES", "");
    const { auth } = await import("@/lib/auth");
    expect(auth.options.advanced?.ipAddress?.trustedProxies).toBeUndefined();
  });
});
