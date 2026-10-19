# 0005 — Frontend data: TanStack Query, optimistic updates, realtime cache patches

- Status: Accepted · 2026-10-18

## What the frontend does, step by step

1. **Load:** opening a board fetches its tasks once and keeps them in a local cache (TanStack Query, key `["tasks", projectId]`).
2. **Act:** when you drag a card or edit a field, the cache is changed **immediately** (optimistic update). The screen updates in the same frame. The request goes to the API in the background.
3. **Fail:** if the request fails, the cache goes back to how it was and a toast explains what happened, with retry.
4. **Others act:** a realtime event (ADR 0003) arrives and is written straight into the cache (`setQueryData`). No refetch, no spinner.
5. **Reconnect:** after a dropped connection, the project is refetched once to catch up.

Result: every interaction feels instant, which is the "Linear feel". The network is never on the path between your hand and the pixels.

## Why TanStack Query

Built-in optimistic updates with rollback, request dedupe, cache keyed by query, devtools. It is the most used tool for exactly this job in React.

## Alternatives

| Option | Why not |
| --- | --- |
| SWR | Smaller and simpler; optimistic rollback and fine-grained cache edits are more manual. |
| Plain `useState` / Zustand + `fetch` | We would rebuild caching, dedupe and rollback by hand, with bugs. |
| Next.js Server Actions + `revalidate` | Round-trip to the server on every action; not instant. Fine for forms, wrong for drag-and-drop. |
| Sync engine (Replicache, Zero) | Better offline story, much more complexity. Revisit later (ADR 0003). |
