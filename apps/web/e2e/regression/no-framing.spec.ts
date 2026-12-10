// Bug: no page set X-Frame-Options or a frame-ancestors policy, so any site
// could frame the board and trick a click on a single-click action (delete a
// task, accept an invite). Found in an audit on 2026-12-10.
import { expect, test } from "@playwright/test";

test("pages refuse to be framed", async ({ request }) => {
  for (const path of ["/", "/login"]) {
    const res = await request.get(path);
    expect(res.headers()["x-frame-options"]).toBe("DENY");
    expect(res.headers()["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
  }
});
