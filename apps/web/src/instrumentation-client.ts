import { DATA_SOURCE } from "@/lib/data-source";

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

// Demo build only: it holds seed data. The API build shows real team data and
// must never be recorded. Without a key (dev, forks) nothing loads either.
if (key && DATA_SOURCE === "demo") {
  // posthog-js is ~130 KB gzipped: imported here it ran before hydration on
  // every page. Loaded once the page is idle, it stays out of the first paint
  // and of interaction; the pageview still counts, a moment later.
  const start = () =>
    import("posthog-js").then(({ default: posthog }) =>
      posthog.init(key, {
        // Same-origin proxy (rewrites in next.config.ts) so ad blockers don't
        // drop events and replays, and the CSP can stay 'self'.
        api_host: "/ingest",
        ui_host: "https://us.posthog.com",
        // Memory only: no cookie or localStorage, so no consent banner. A
        // returning visitor counts as new.
        persistence: "memory",
        capture_pageview: true,
        // The pageleave event carries the max scroll depth.
        capture_pageleave: true,
        session_recording: { maskAllInputs: true },
      }),
    );
  // Safari has no requestIdleCallback
  if ("requestIdleCallback" in window) {
    requestIdleCallback(start, { timeout: 4000 });
  } else {
    setTimeout(start, 2000);
  }
}
