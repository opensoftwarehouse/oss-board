// Bug (0a4423e, no test until 2026-12-10): the no-cache rule for pages also
// matched files and RSC prefetches, so static prefetches lost their CDN
// caching. Only HTML documents get "private, no-cache" (which, unlike
// no-store, keeps them in the back/forward cache).
import { expect, test } from "@playwright/test";

test("only HTML documents are marked no-cache", async ({ request }) => {
  const page = await request.get("/login");
  expect(page.headers()["cache-control"]).toBe("private, no-cache");
  const file = await request.get("/favicon.ico");
  expect(file.headers()["cache-control"]).not.toBe("private, no-cache");
});
