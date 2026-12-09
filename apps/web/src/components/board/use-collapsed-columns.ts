"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { STATUSES, type Status } from "@/lib/api/types";

// Per project and per device: someone who folds Done on a laptop may want it
// open on the big screen, so this lives in localStorage, not on the account.
const key = (projectId: string) => `oss.collapsed.${projectId}`;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  // another tab on this device folding a column
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(projectId: string): string {
  try {
    return localStorage.getItem(key(projectId)) ?? "[]";
  } catch {
    // blocked site data: every column stays open
    return "[]";
  }
}

function parse(raw: string): Set<Status> {
  try {
    const list: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(list)
        ? list.filter((s): s is Status => STATUSES.includes(s as Status))
        : [],
    );
  } catch {
    return new Set();
  }
}

/** Which columns are folded on this board, on this device. */
export function useCollapsedColumns(projectId: string) {
  // the raw string is the snapshot: stable between renders until it changes
  const raw = useSyncExternalStore(
    subscribe,
    () => read(projectId),
    () => "[]",
  );
  const collapsed = useMemo(() => parse(raw), [raw]);
  const toggle = useCallback(
    (status: Status) => {
      const next = parse(read(projectId));
      if (next.has(status)) next.delete(status);
      else next.add(status);
      try {
        localStorage.setItem(key(projectId), JSON.stringify([...next]));
      } catch {
        // not saved, and so not applied: nothing changes on screen either
      }
      for (const listener of listeners) listener();
    },
    [projectId],
  );
  return { collapsed, toggle };
}
