"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { applyRealtimeEvent } from "@/lib/api/cache";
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

  useEffect(() => {
    const apply = dropRepeats((event) => applyRealtimeEvent(qc, event));
    const offs = joined
      .split("|")
      .map((topic) => realtime.subscribe(topic, apply));
    return () => {
      for (const off of offs) off();
    };
  }, [joined, qc, realtime]);

  // Missed events cannot be replayed, so refetch what is on screen
  useEffect(
    () => realtime.onResync?.(() => void qc.invalidateQueries()),
    [qc, realtime],
  );
}
