"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * How this device shows and sends pointers (ADR 0023). Per device, not per
 * person: whether a direct link can form depends on the network you are on.
 */
export type CursorPrefs = {
  /** "server": through the API's socket. "lan": straight to peers on this network, the socket as fallback */
  transport: "server" | "lan";
  /** Other people's cursors on the board */
  showOthers: boolean;
};

const KEY = "oss.cursors";
const CHANGED = "oss:cursors";
const DEFAULTS: CursorPrefs = { transport: "server", showOthers: true };

function read(): CursorPrefs {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return {
      transport: stored.transport === "lan" ? "lan" : "server",
      showOthers: stored.showOthers !== false,
    };
  } catch {
    return DEFAULTS;
  }
}

/** Defaults on first paint (the server cannot know), then the stored choice. */
export function useCursorPrefs() {
  const [prefs, setPrefs] = useState(DEFAULTS);
  useEffect(() => {
    const sync = () => setPrefs(read());
    sync();
    // another tab, or another component of this one, changed them
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGED, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGED, sync);
    };
  }, []);
  const update = useCallback((patch: Partial<CursorPrefs>) => {
    const next = { ...read(), ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage blocked: the choice lasts for this page only
    }
    setPrefs(next);
    window.dispatchEvent(new Event(CHANGED));
  }, []);
  return [prefs, update] as const;
}
