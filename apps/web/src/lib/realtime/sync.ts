"use client";

import {
  type InvalidateQueryFilters,
  type Query,
  type QueryClient,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { applyRealtimeEvent, keys } from "@/lib/api/cache";
import { useServices } from "@/lib/api/context";
import { type RealtimeHandler, topics } from "./types";

/**
 * Wraps a handler so an event id it has already seen is dropped. A WebSocket
 * that reconnects may replay events; applying one twice is harmless for an
 * upsert but not for every future event, so dedupe at the edge (ADR 0003).
 * Only the last `limit` ids are kept, enough to cover a replay window.
 */
export function dropRepeats(
  handler: RealtimeHandler,
  limit = 500,
): RealtimeHandler {
  const seen = new Set<string>();
  return (event) => {
    if (seen.has(event.id)) return;
    seen.add(event.id);
    // Sets iterate in insertion order, so the first id is the oldest
    if (seen.size > limit) seen.delete(seen.values().next().value as string);
    handler(event);
  };
}

/**
 * Patches the query cache from realtime events on the given topics. Events
 * are applied directly (no refetch), so another client's change appears
 * without a round trip.
 */
export function useRealtimeSync(topicList: readonly string[]) {
  const qc = useQueryClient();
  const { realtime } = useServices();
  // A joined string is a stable dependency for the effect
  const joined = [topics.demo, ...topicList].join("|");
  const subscribed = useRef(new Map<string, () => void>());
  const [apply] = useState(() =>
    dropRepeats((event) => applyRealtimeEvent(qc, event)),
  );

  // Topic by topic: a new project must not unsubscribe and resubscribe every
  // other topic, which made the socket refetch the whole cache on every
  // client in the workspace
  useEffect(() => {
    const want = new Set(joined.split("|"));
    const live = subscribed.current;
    for (const [topic, off] of live) {
      if (!want.has(topic)) {
        off();
        live.delete(topic);
      }
    }
    for (const topic of want) {
      if (!live.has(topic)) live.set(topic, realtime.subscribe(topic, apply));
    }
  }, [joined, realtime, apply]);

  useEffect(() => {
    const live = subscribed.current;
    return () => {
      for (const off of live.values()) off();
      live.clear();
    };
  }, []);

  // Missed events cannot be replayed, so refetch what is on screen, for the
  // topics that may have missed some
  useEffect(
    () =>
      realtime.onResync?.((list) => {
        for (const filters of resyncFilters(list)) resync(qc, filters);
      }),
    [qc, realtime],
  );
}

/**
 * Refetches what `filters` match. A fetch already running may have read the
 * server before the subscription went live, so it still needs a refetch, but
 * cancelling it (TanStack's default) threw away the board's first load and
 * kept it blank until a second one. It now lands and shows, then the query
 * refetches once.
 */
export function resync(qc: QueryClient, filters: InvalidateQueryFilters) {
  const running = qc
    .getQueryCache()
    .findAll(filters)
    .filter((q) => q.state.fetchStatus === "fetching");
  void qc.invalidateQueries(filters, { cancelRefetch: false });
  for (const query of running) {
    // two resyncs during one fetch both land here: share one refetch
    const again = () =>
      qc.invalidateQueries(
        { queryKey: query.queryKey, exact: true },
        { cancelRefetch: false },
      );
    void query.promise?.then(again, again);
  }
}

const keyOf = (q: Query) => q.queryKey[0] as string;

/**
 * What to refetch after events on `list` may have been missed. Image bytes
 * never change for an id, so they never refetch.
 */
export function resyncFilters(
  list: readonly string[] | null,
): InvalidateQueryFilters[] {
  if (list === null) {
    return [{ predicate: (q) => keyOf(q) !== keys.attachment("")[0] }];
  }
  return list.flatMap((topic): InvalidateQueryFilters[] => {
    const [kind, id = ""] = topic.split(":");
    if (kind === "workspace") {
      return [
        { queryKey: keys.workspaces },
        { queryKey: keys.projects(id) },
        { queryKey: keys.labels(id) },
        { queryKey: keys.labelUsage(id) },
        { queryKey: keys.members(id) },
        { queryKey: keys.invites(id) },
      ];
    }
    if (kind === "project") {
      // details and label lists are keyed by task or label, not project
      return [
        { queryKey: keys.tasks(id) },
        { queryKey: keys.task("").slice(0, 1) },
        { queryKey: keys.labelTasks("").slice(0, 1) },
      ];
    }
    return [];
  });
}
