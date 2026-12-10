// Bug: every "subscribed" reply refetched the whole cache (images included),
// and any change to the topic list (someone creates a project) unsubscribed
// and resubscribed every topic, so each client in the workspace refetched
// everything; a socket's 10-minute renewal did the same in every tab.
// Symptom: useRealtimeSync tore all topics down on each change, and the
// resync listener called invalidateQueries() with no filter.
// Found in an audit on 2026-12-10.
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { keys } from "@/lib/api/cache";
import { ApiProviders } from "@/lib/api/context";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import { resync, resyncFilters, useRealtimeSync } from "@/lib/realtime/sync";

describe("regression: resync-only-what-was-missed", () => {
  it("subscribes only the topic that was added", () => {
    const api = new MockApi({
      latencyMs: 0,
      persistence: new MemoryPersistence(),
    });
    const realtime = new MemoryRealtime(new MemoryBus());
    const subscribe = vi.spyOn(realtime, "subscribe");
    const qc = new QueryClient();
    const { rerender } = renderHook(({ list }) => useRealtimeSync(list), {
      initialProps: { list: ["workspace:w", "project:a"] },
      wrapper: ({ children }) => (
        <ApiProviders services={{ api, demo: api, realtime }} queryClient={qc}>
          {children}
        </ApiProviders>
      ),
    });
    expect(subscribe).toHaveBeenCalledTimes(3); // demo, workspace, project
    rerender({ list: ["workspace:w", "project:a", "project:b"] });
    expect(subscribe).toHaveBeenCalledTimes(4);
    expect(subscribe).toHaveBeenLastCalledWith("project:b", expect.anything());
  });

  it("refetches a subscribed project's data, not images or other workspaces", async () => {
    const qc = new QueryClient();
    const seed = (key: readonly unknown[]) => qc.setQueryData(key, []);
    for (const key of [
      keys.tasks("a"),
      keys.tasks("b"),
      keys.task("t1"),
      keys.attachment("img"),
      keys.members("w"),
    ])
      seed(key);
    for (const filters of resyncFilters(["project:a"]))
      await qc.invalidateQueries(filters);
    const stale = (key: readonly unknown[]) =>
      qc.getQueryState(key)?.isInvalidated;
    expect(stale(keys.tasks("a"))).toBe(true);
    expect(stale(keys.task("t1"))).toBe(true);
    expect(stale(keys.tasks("b"))).toBe(false);
    expect(stale(keys.attachment("img"))).toBe(false);
    expect(stale(keys.members("w"))).toBe(false);

    for (const filters of resyncFilters(null))
      await qc.invalidateQueries(filters);
    expect(stale(keys.members("w"))).toBe(true);
    expect(stale(keys.attachment("img"))).toBe(false);
  });

  // The first subscribe's resync cancelled the board's first load, still in
  // flight, and started over: the board stayed blank for a second fetch.
  it("lets a running fetch land, then refetches once", async () => {
    const qc = new QueryClient();
    let calls = 0;
    const queryFn = () =>
      new Promise<number>((done) => {
        calls += 1;
        const n = calls;
        setTimeout(() => done(n), 40);
      });
    const { result } = renderHook(
      () => useQuery({ queryKey: keys.tasks("a"), queryFn }),
      {
        wrapper: ({ children }) => (
          <QueryClientProvider client={qc}>{children}</QueryClientProvider>
        ),
      },
    );
    await waitFor(() => expect(calls).toBe(1));
    resync(qc, { queryKey: keys.tasks("a") });
    // the first fetch is not thrown away: its result shows
    await waitFor(() => expect(result.current.data).toBe(1));
    // then exactly one refetch, after it
    await waitFor(() => expect(result.current.data).toBe(2));
    expect(calls).toBe(2);
  });
});
