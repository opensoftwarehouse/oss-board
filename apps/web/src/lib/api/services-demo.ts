import { BroadcastRealtime } from "@/lib/realtime/broadcast";
import { MemoryRealtime } from "@/lib/realtime/memory";
import type { Services } from "./context";
import { LocalStoragePersistence, MemoryPersistence, MockApi } from "./mock";

/** Reads a number from localStorage; used for the e2e/dev latency override. */
function readNumber(key: string): number | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null && raw !== "" && Number.isFinite(Number(raw))) {
      return Number(raw);
    }
  } catch {
    // storage unavailable
  }
  return undefined;
}

/** The demo wiring: mock API on localStorage, realtime over BroadcastChannel. */
export function createDemoServices(): Services {
  const browser = typeof window !== "undefined";
  // BroadcastChannel would keep the server process open, so SSR gets memory
  const realtime = browser ? new BroadcastRealtime() : new MemoryRealtime();
  const api = new MockApi({
    persistence: browser
      ? new LocalStoragePersistence()
      : new MemoryPersistence(),
    realtime,
    latencyMs: browser ? readNumber("oss.latency") : undefined,
  });
  return { api, demo: api, realtime };
}
