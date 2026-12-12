// @vitest-environment node
// Bug: githubLogin was written once, at sign-up. Someone who renamed their
// GitHub account kept the old login in every JWT (the `handle` claim), so a
// GitHub invite sent to that old login, now owned by someone else, could be
// accepted by the wrong person (members.rs matches invites by handle).
// Better Auth only rewrites mapped profile fields on sign-in when the
// provider sets overrideUserInfoOnSignIn. Found in an audit on 2026-12-12.
import { describe, expect, it } from "vitest";

describe("regression: github-login-follows-renames", () => {
  it("refreshes the GitHub login on every sign-in", async () => {
    const { auth } = await import("@/lib/auth");
    const github = auth.options.socialProviders?.github;
    expect(github?.overrideUserInfoOnSignIn).toBe(true);
    // and the refreshed field is the login invites match on
    const mapped = await github?.mapProfileToUser?.({
      login: "new-login",
    } as never);
    expect(mapped).toMatchObject({ githubLogin: "new-login" });
  });
});
