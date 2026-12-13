import { BroadcastRealtime } from "@/lib/realtime/broadcast";
import {
  MemoryBus,
  MemoryPresence,
  MemoryRealtime,
} from "@/lib/realtime/memory";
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

/**
 * A demo of its own for a board embedded in another page (the landing): seeded
 * fresh, held in memory, with no latency. It never writes to the visitor's
 * saved demo and no other tab hears it, so playing with it leaves nothing
 * behind.
 */
export function createIsolatedDemoServices(): Services {
  const realtime = new MemoryRealtime();
  const api = new MockApi({
    persistence: new MemoryPersistence(),
    realtime,
    latencyMs: 0,
  });
  return { api, demo: api, realtime };
}

/**
 * Two clients of one isolated demo, as two tabs on one server would be: they
 * share the data, each hears the other's changes over realtime (an instance
 * never hears its own), and each sees the other's pointer, under the name
 * given for it. Like `createIsolatedDemoServices`, nothing reaches the
 * visitor's saved demo or other tabs.
 */
export function createIsolatedDemoPair(
  /** pass one to listen in: a `MemoryRealtime` on it hears both clients */
  bus = new MemoryBus(),
  /** how each client's pointer is labelled on the other's board */
  names: [string, string] = ["You", "Teammate"],
): [Services, Services] {
  const persistence = new MemoryPersistence();
  const client = (i: number): Services => {
    const realtime = new MemoryRealtime(bus);
    const api = new MockApi({ persistence, realtime, latencyMs: 0 });
    const presence = new MemoryPresence(bus, {
      clientId: `twin-${i}`,
      userId: `twin-${i}`,
      name: names[i],
      handle: names[i],
      avatarUrl: null,
    });
    return { api, demo: api, realtime, presence };
  };
  return [client(0), client(1)];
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
