// Bug: the only CSP was frame-ancestors, so an XSS could load scripts from
// any host and post data anywhere, and with no HSTS a network attacker could
// keep a visitor on plain HTTP. Found in an audit on 2026-12-12.
import { expect, test } from "@playwright/test";
import { openBoard } from "../helpers";

test("pages send a script CSP, HSTS and the other hardening headers", async ({
  request,
}) => {
  for (const path of ["/", "/login"]) {
    const h = (await request.get(path)).headers();
    const csp = h["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  }
});

test("the policy blocks nothing the app itself loads", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (v: string) =>
    violations.push(v),
  );
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      // @ts-expect-error exposed above
      window.reportViolation(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await openBoard(page);
  await page.waitForLoadState("networkidle");
  expect(violations).toEqual([]);
});
