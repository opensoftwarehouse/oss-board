# 0003 — Realtime behind one interface, guarded by contract tests

- Status: Accepted · 2026-10-18
- Importance: **high**. Realtime is the core promise of the product. Read this before touching anything that publishes or listens to events.

## Problem

Every client looking at a project must see changes from others within ~100 ms, without refreshing. We want to start simple (one server) and later scale to several servers **without regressions**.

## Decision

All code publishes and listens through **one interface**:

```ts
interface Realtime {
  publish(topic: string, event: RealtimeEvent): void | Promise<void>
  subscribe(topic: string, handler: (event: RealtimeEvent) => void): () => void // returns unsubscribe
}
```

(The Rust API has the same shape as a trait.) Nothing else in the codebase knows how events travel.

Implementations, in the order we will use them:

| Implementation | Where | Scales to | Notes |
| --- | --- | --- | --- |
| `BroadcastChannel` | demo frontend (today) | tabs of one browser | Lets two tabs sync with no backend. |
| WebSocket client | frontend (with the API) | — | Connects to `/api/ws`, subscribes per project topic. |
| `tokio::sync::broadcast` in memory | API v0 | **one** API instance | Simplest possible; zero infra. |
| Postgres `LISTEN/NOTIFY` | API later | many instances | Every instance hears every write. On Neon it needs a **direct** (non-pooled) connection for the listener. Payload limit 8000 bytes, so send ids + small diffs. |

## How we guarantee "no regression" when swapping

1. **Contract test suite** (`realtime.contract.ts` in web, a matching `realtime_contract` module in Rust). Every implementation runs the *same* tests:
   - a subscriber receives events published to its topic, in publish order;
   - it does not receive events from other topics;
   - after unsubscribe, nothing more arrives;
   - several subscribers on one topic all receive each event;
   - a publisher does not get its own event echoed back twice (dedupe by event id).
2. **The swap is config, not code.** `REALTIME_BACKEND=memory|postgres`. Same handlers, same events.
3. **CI runs the contract against every implementation.** If the new one fails any case, the swap does not merge.
4. **Clients never trust events blindly.** Each event carries `version` (row `updated_at` or a counter); a client ignores events older than what it has, and refetches the project on reconnect. So a dropped or reordered message self-heals instead of corrupting the board.

If an implementation cannot pass the contract (that is, it would regress), we do not adopt it and pick another option, as agreed.

## Event shape

Update 2026-12-13: the shape first sketched here (one `task.moved` type, a free-form `payload`) did not survive. A move is a `task.updated` whose `changes` carry `status` and `rank`. Events now cover tasks, labels, projects, members and invites, each with `id`, `actorId` and, for task events, `version`. The `Realtime` interface also has `close()` and an optional `onResync()` hook, and `publish` returns `void`. `apps/web/src/lib/realtime/types.ts` is the source of truth.

Topics: `project:<projectId>`, `workspace:<workspaceId>` and `demo`.

## Alternatives

| Option | Why not |
| --- | --- |
| Polling every N seconds | Laggy and wasteful. |
| Server-Sent Events | One-way; fine for events, but presence/cursors want client→server too. WebSocket covers both. |
| Hosted realtime (Pusher, Ably, Supabase Realtime) | Cost and vendor lock-in; data leaves our stack. |
| Redis pub/sub | One more service to run. `LISTEN/NOTIFY` gives us multi-instance with the DB we already have. |
| Full sync engine (Replicache, Zero, Electric) | Most powerful (offline, conflict-free), far more complex. Revisit if offline editing becomes a goal. |
