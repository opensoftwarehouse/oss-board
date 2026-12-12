# 0027 — Landing analytics: PostHog with session replay, demo build only

- Status: Proposed · 2026-12-12
- Builds on: ADR 0012 (backend-free demo), ADR 0026 (the landing page)

## Context

The owner wants to see how far visitors get on the landing and where they stop: session replay, scroll depth and the funnel landing to demo, not just visit counts. The public surface (`/` and the demo board) holds only seed data. The API build shows real team data.

## Decision

1. **PostHog Cloud (US)**, through `posthog-js` initialised in `src/instrumentation-client.ts`. The library (~130 KB gzipped) is imported dynamically once the page is idle (`requestIdleCallback`, a timeout on Safari): a static import put it in every page's first load, ahead of hydration, key or no key.
2. **Same-origin proxy.** The browser talks to `/ingest`, which `next.config.ts` rewrites to PostHog (`skipTrailingSlashRedirect` is on because its API paths end in a slash). Ad blockers drop far fewer events, and the CSP stays `'self'` for scripts and connections.
3. **Memory persistence.** No cookie, no `localStorage`, so no consent banner. A returning visitor counts as a new one.
4. **Inputs masked** (`session_recording.maskAllInputs`), set explicitly.
5. **Demo build only, and only with a key.** It starts when `NEXT_PUBLIC_POSTHOG_KEY` is set and `DATA_SOURCE === "demo"`. The API build never records; dev and forks send nothing.
6. Pageview and pageleave are captured; pageleave carries the max scroll depth.

## Alternatives

- **Vercel Web Analytics.** Counts only, no replay, and ties hosting to Vercel while deploy is open question 1.
- **Plausible / Umami.** Privacy-friendly counts, no session replay.
- **Microsoft Clarity.** Free replay, but it sets cookies (needs a consent banner) and sends data to Microsoft.
- **Self-hosted OpenReplay / PostHog.** Another service to run.

## Consequences

- CSP: with the proxy, `script-src` and `connect-src` stay `'self'`. The recorder builds an inline worker from a Blob (`new Worker(URL.createObjectURL(new Blob(...)))` in `dist/lazy-recorder.js`, `recorder.js`, `rrweb.js`), inside a try/catch that falls back to the main thread. A future CSP needs `worker-src 'self' blob:` to keep it off the fallback.
- A third-party processor (PostHog, US) receives anonymised replays of the demo.
- The replay toggle lives in the PostHog project settings, not in code.
- `skipTrailingSlashRedirect` turns off Next's slash redirects app-wide; `/x/` no longer redirects to `/x`.
