import type { Realtime, RealtimeEvent, RealtimeHandler } from "./types";

/** A shared in-process bus; instances created from one bus see each other. */
export class MemoryBus {
  readonly instances = new Set<MemoryRealtime>();
}

/** In-memory implementation, for tests and as a fallback without BroadcastChannel. */
export class MemoryRealtime implements Realtime {
  private handlers = new Map<string, Set<RealtimeHandler>>();

  constructor(private bus: MemoryBus = new MemoryBus()) {
    bus.instances.add(this);
  }

  publish(topic: string, event: RealtimeEvent) {
    for (const peer of this.bus.instances) {
      if (peer === this) continue;
      // structuredClone mimics the serialisation a real transport applies
      const copy = structuredClone(event);
      for (const handler of peer.handlers.get(topic) ?? []) handler(copy);
    }
  }

  subscribe(topic: string, handler: RealtimeHandler) {
    const handlers = this.handlers.get(topic) ?? new Set<RealtimeHandler>();
    this.handlers.set(topic, handlers);
    handlers.add(handler);
    return () => {
      handlers.delete(handler);
    };
  }

  close() {
    this.bus.instances.delete(this);
    this.handlers.clear();
  }
}
