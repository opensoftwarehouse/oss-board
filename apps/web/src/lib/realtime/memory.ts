import type { Peer, PresenceMessage, PresenceTransport } from "./presence";
import type { Realtime, RealtimeEvent, RealtimeHandler } from "./types";

/** A shared in-process bus; instances created from one bus see each other. */
export class MemoryBus {
  readonly instances = new Set<MemoryRealtime>();
  readonly presences = new Set<MemoryPresence>();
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

/**
 * Presence between clients on one bus (the landing's twin boards): each
 * pointer reaches the others, a tick later as over a network. No direct
 * links, so LAN mode falls back to it like to the server.
 */
export class MemoryPresence implements PresenceTransport {
  private handlers = new Set<(message: PresenceMessage) => void>();

  constructor(
    private bus: MemoryBus,
    private peer: Peer,
  ) {
    bus.presences.add(this);
  }

  get clientId() {
    return this.peer.clientId;
  }

  sendPresence(topic: string, state: unknown) {
    const message = { topic, from: this.peer, state: structuredClone(state) };
    queueMicrotask(() => {
      for (const other of this.bus.presences) {
        if (other === this) continue;
        for (const handler of other.handlers) handler(message);
      }
    });
  }

  onPresence(handler: (message: PresenceMessage) => void) {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  sendSignal() {}

  onSignal() {
    return () => {};
  }
}
