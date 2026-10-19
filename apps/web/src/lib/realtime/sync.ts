"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { applyRealtimeEvent } from "@/lib/api/cache";
import { useServices } from "@/lib/api/context";
import { topics } from "./types";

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
    const offs = joined
      .split("|")
      .map((topic) =>
        realtime.subscribe(topic, (event) => applyRealtimeEvent(qc, event)),
      );
    return () => {
      for (const off of offs) off();
    };
  }, [joined, qc, realtime]);
}
