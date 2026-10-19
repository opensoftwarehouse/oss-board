import type { Realtime, RealtimeEvent, RealtimeHandler } from "./types";

type Message = { topic: string; event: RealtimeEvent };

/**
 * Realtime over BroadcastChannel: every tab (and every instance in one tab)
 * on the same channel name sees the events the others publish. An instance
 * never receives its own messages, which is also what a server fan-out that
 * excludes the sender would do.
 */
export class BroadcastRealtime implements Realtime {
  private channel: BroadcastChannel | null;
  private handlers = new Map<string, Set<RealtimeHandler>>();

  constructor(name = "oss-realtime") {
    this.channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(name);
    if (this.channel) {
      this.channel.onmessage = (e: MessageEvent<Message>) => {
        const { topic, event } = e.data;
        for (const handler of this.handlers.get(topic) ?? []) handler(event);
      };
    }
  }

  publish(topic: string, event: RealtimeEvent) {
    this.channel?.postMessage({ topic, event } satisfies Message);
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
    this.channel?.close();
    this.channel = null;
    this.handlers.clear();
  }
}
