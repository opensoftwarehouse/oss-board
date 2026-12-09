import { describe, expect, it } from "vitest";
import { privacyHooks } from "./auth-privacy";

describe("privacyHooks (ADR 0019)", () => {
  it("never stores GitHub's tokens", async () => {
    const account = {
      id: "a1",
      providerId: "github",
      accessToken: "gho_secret",
      refreshToken: "ghr_secret",
      idToken: "id",
      accessTokenExpiresAt: new Date(),
    };
    for (const hook of [
      privacyHooks.account.create,
      privacyHooks.account.update,
    ]) {
      const { data } = await hook.before(account);
      expect(data).toMatchObject({ id: "a1", providerId: "github" });
      expect(data.accessToken).toBeNull();
      expect(data.refreshToken).toBeNull();
      expect(data.idToken).toBeNull();
      expect(data.accessTokenExpiresAt).toBeNull();
    }
  });

  it("never stores the session's IP address or user agent", async () => {
    const session = { id: "s1", ipAddress: "10.0.0.7", userAgent: "Firefox" };
    for (const hook of [
      privacyHooks.session.create,
      privacyHooks.session.update,
    ]) {
      const { data } = await hook.before(session);
      expect(data).toEqual({ id: "s1", ipAddress: null, userAgent: null });
    }
  });
});
