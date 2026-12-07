# 0017 — Performance: scenes off the main thread, deferred UI code, cache model

- Status: Accepted · 2026-12-07
- Related: ADR 0005 (frontend data), ADR 0015 (dither surfaces)

## Context

We measured a production build under 4× CPU throttling (a mid-range phone) with Playwright and the Performance/Event Timing APIs, following Google's web guidance (Core Web Vitals: LCP, INP, CLS).

Load was fine: LCP was 136ms on login and CLS was at most 0.012. Responsiveness was not. Every dither canvas computed its dots on the main thread. With the board idle, the main thread was 44% busy. With the task panel open (field plus landscape) or the demo agents running, it was 100% busy. Clicking cards gave an INP of 568ms, where "good" is under 200ms. Google's guidance is to move continuous work above about 250ms per task into a Web Worker.

## Decision

1. **Scenes render in a worker.** `components/scene/scene.worker.ts` owns every board field, settings strip, login hero and task landscape. Each `<canvas>` hands over its control with `transferControlToOffscreen()`. The page sends only size, visibility (IntersectionObserver and `visibilitychange`), pointer position and theme colours. A single `MutationObserver` on `<html>` replaces the old per-frame style reads. `host.ts` keeps a canvas's worker entry across a quick remount, because a canvas can be transferred only once (React StrictMode mounts twice). The card hover canvas stays on the main thread: it is small, short-lived, and exists only on the hovered card.
2. **UI that opens later loads later.** The task panel, the command palette and the shortcut sheet use `next/dynamic` with `ssr: false` and are preloaded when the browser is idle (`requestIdleCallback`, with a timeout fallback for Safari). They open from clicks and keys, so they still appear without a wait. The demo agents load only when someone turns them on. `ssr: false` matters for components that are always mounted, like the closed palette: without their own Suspense boundary, they held the whole shell until their code arrived, which added about 120ms to the board's LCP.
3. **Cache model with realtime.**
   - **Data:** TanStack Query keeps `staleTime: Infinity` and no refetch on focus, because realtime events patch the cache (ADR 0005). Caching data does not conflict with realtime; refetching on a timer would only duplicate it.
   - **Assets:** Next serves hashed assets as `immutable`.
   - **Pages:** pages are dynamic only because they read the locale cookie, and they hold no private data. They are served with `Cache-Control: private, no-cache` instead of Next's default `no-store`. The browser still revalidates on every load, but `no-store` would keep them out of the back/forward cache.

## Results (4× CPU, median of runs)

| | Before | After |
| --- | --- | --- |
| INP, clicking cards | 568ms | 80–104ms |
| Main thread busy, board idle | 44% | 0% |
| Board with the panel open | 100% | 5–6% |
| Board with agents on | 100% | 12–17% |
| Login idle, desktop / mobile | 49% / 70% | 3–4% / 3% |
| TBT login, desktop / mobile | 167 / 196ms | 107 / 131ms |
| LCP login / board / labels | 136 / 1148 / 600ms | 140 / 1156 / 160ms |

## Consequences

- OffscreenCanvas in workers is Baseline widely available, so there is no main-thread fallback. A browser without it shows the page without the decorative canvases.
- A scene's spec is read once per canvas. Changing a scene means remounting the canvas (a `key`), which the panel already does per task.
- The board's LCP is the first card title, behind three sequential requests: workspace, then projects, then tasks. In the demo each one is a simulated 120ms. A real API should expose one request for a board by slug, or start them in parallel. That change belongs to the API design, not to this ADR.
- Headless Chrome cannot confirm a real back/forward restore: the automation layer disables bfcache. The page-side blocker (`no-store`) is gone, and the realtime BroadcastChannel is not reported as a blocker.
