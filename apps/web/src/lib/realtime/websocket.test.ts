// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { realtimeContract } from "./realtime.contract";
import type { Realtime, RealtimeEvent } from "./types";
import { type SocketLike, WebSocketRealtime } from "./websocket";

type Sent = { type: string; token?: string; clientId?: string; topic?: string };

/**
 * Plays the API's /ws protocol in memory (crates/api/src/routes/ws.rs):
 * auth first, then subscribe; it fans events out minus the writer's echo.
 * Deliveries are asynchronous, like a network.
 */
class FakeServer {
  sockets = new Set<FakeSocket>();
  urls: string[] = [];

  create = (url: string): SocketLike => {
    this.urls.push(url);
    const socket = new FakeSocket(this);
    this.sockets.add(socket);
    setTimeout(() => socket.onopen?.(), 0);
    return socket;
  };

  publish(topic: string, event: RealtimeEvent, origin?: string) {
    for (const socket of this.sockets) {
      if (socket.topics.has(topic) && socket.clientId !== origin) {
        socket.deliver({ type: "event", topic, event });
      }
    }
  }

  /** The connection drops, as when the API restarts. */
  dropAll() {
    for (const socket of [...this.sockets]) socket.close();
  }

  get live() {
    return [...this.sockets];
  }
}

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  sent: Sent[] = [];
  topics = new Set<string>();
  clientId?: string;
  private closed = false;

  constructor(private server: FakeServer) {}

  send(data: string) {
    const message = JSON.parse(data) as Sent;
    this.sent.push(message);
    if (message.type === "auth") {
      if (message.token !== "jwt") return this.close(4401);
      this.clientId = message.clientId;
      this.deliver({ type: "ready" });
    } else if (message.type === "subscribe" && message.topic) {
      this.topics.add(message.topic);
      this.deliver({ type: "subscribed", topic: message.topic });
    } else if (message.type === "unsubscribe" && message.topic) {
      this.topics.delete(message.topic);
    }
  }

  deliver(message: object) {
    setTimeout(() => {
      if (!this.closed) this.onmessage?.({ data: JSON.stringify(message) });
    }, 0);
  }

  close(code = 1000) {
    if (this.closed) return;
    this.closed = true;
    this.server.sockets.delete(this);
    setTimeout(() => this.onclose?.({ code }), 0);
  }
}

function client(
  server: FakeServer,
  options: {
    getToken?: (o: { fresh: boolean }) => Promise<string | null>;
    clientId?: string;
    silentAfterMs?: number;
  } = {},
) {
  return new WebSocketRealtime({
    url: () => "ws://test/api/ws",
    getToken: options.getToken ?? (async () => "jwt"),
    clientId: options.clientId ?? "tab",
    createSocket: server.create,
    backoff: () => 0,
    silentAfterMs: options.silentAfterMs,
  });
}

const settle = (ms = 20) => new Promise((r) => setTimeout(r, ms));

const event = (id: string): RealtimeEvent => ({
  id: `e_${id}`,
  actorId: "u1",
  type: "task.deleted",
  version: 1,
  taskId: id,
  projectId: "p1",
});

// The first client of the pair stands in for the API, the only publisher
// over this transport: WebSocketRealtime.publish is deliberately a no-op.
realtimeContract("WebSocket", () => {
  const server = new FakeServer();
  const api: Realtime = {
    publish: (topic, e) => server.publish(topic, e),
    subscribe: () => () => {},
    close: () => {},
  };
  return [api, client(server)];
});

describe("WebSocketRealtime", () => {
  it("signs in with its first message, then subscribes", async () => {
    const server = new FakeServer();
    const rt = client(server, { clientId: "tab-1" });
    rt.subscribe("project:p1", () => {});
    await settle();
    expect(server.urls).toEqual(["ws://test/api/ws"]);
    expect(server.live[0]?.sent).toEqual([
      { type: "auth", token: "jwt", clientId: "tab-1" },
      { type: "subscribe", topic: "project:p1" },
    ]);
    rt.close();
  });

  it("opens one socket however many topics it listens to", async () => {
    const server = new FakeServer();
    const rt = client(server);
    rt.subscribe("a", () => {});
    rt.subscribe("b", () => {});
    await settle();
    rt.subscribe("c", () => {});
    await settle();
    expect(server.urls).toHaveLength(1);
    expect(server.live[0]?.topics).toEqual(new Set(["a", "b", "c"]));
    rt.close();
  });

  it("unsubscribes from the server when the last handler of a topic leaves", async () => {
    const server = new FakeServer();
    const rt = client(server);
    const off1 = rt.subscribe("t", () => {});
    const off2 = rt.subscribe("t", () => {});
    await settle();
    off1();
    expect(server.live[0]?.topics.has("t")).toBe(true);
    off2();
    expect(server.live[0]?.topics.has("t")).toBe(false);
    rt.close();
  });

  it("refetches once its topics are live, one refetch for many topics", async () => {
    const server = new FakeServer();
    const rt = client(server);
    const resync = vi.fn();
    rt.onResync(resync);
    rt.subscribe("workspace:w", () => {});
    rt.subscribe("project:a", () => {});
    rt.subscribe("project:b", () => {});
    await settle();
    // data loaded before the subscription may already be missing writes,
    // but only on those topics
    expect(resync).toHaveBeenCalledTimes(1);
    expect([...(resync.mock.calls[0]?.[0] ?? [])].sort()).toEqual([
      "project:a",
      "project:b",
      "workspace:w",
    ]);
    rt.close();
  });

  it("reconnects, resubscribes and asks for a refetch", async () => {
    const server = new FakeServer();
    const getToken = vi.fn(async () => "jwt");
    const rt = client(server, { getToken });
    const resync = vi.fn();
    rt.onResync(resync);
    const got: RealtimeEvent[] = [];
    rt.subscribe("t", (e) => got.push(e));
    await settle();
    expect(resync).toHaveBeenCalledTimes(1);

    server.dropAll();
    await settle();
    expect(server.urls).toHaveLength(2);
    expect(getToken).toHaveBeenCalledTimes(2);
    expect(getToken).toHaveBeenLastCalledWith({ fresh: false });
    expect(resync).toHaveBeenCalledTimes(2);

    server.publish("t", event("after"));
    await settle();
    expect(got).toEqual([event("after")]);
    rt.close();
  });

  it("asks for a refetch when the server says events were dropped", async () => {
    const server = new FakeServer();
    const rt = client(server);
    const resync = vi.fn();
    rt.subscribe("t", () => {});
    await settle();
    rt.onResync(resync);
    server.live[0]?.deliver({ type: "resync" });
    await settle();
    expect(resync).toHaveBeenCalledTimes(1);
    // the server cannot say which topic lost events: everything refetches
    expect(resync).toHaveBeenCalledWith(null);
    rt.close();
  });

  it("does not deliver the echo of its own tab's writes", async () => {
    const server = new FakeServer();
    const mine = client(server, { clientId: "tab-a" });
    const other = client(server, { clientId: "tab-b" });
    const seenByMe: RealtimeEvent[] = [];
    const seenByOther: RealtimeEvent[] = [];
    mine.subscribe("t", (e) => seenByMe.push(e));
    other.subscribe("t", (e) => seenByOther.push(e));
    await settle();
    server.publish("t", event("1"), "tab-a");
    await settle();
    expect(seenByMe).toEqual([]);
    expect(seenByOther).toEqual([event("1")]);
    mine.close();
    other.close();
  });

  it("stays offline when signed out instead of retrying in a loop", async () => {
    const server = new FakeServer();
    const rt = client(server, { getToken: async () => null });
    rt.subscribe("t", () => {});
    await settle(50);
    expect(server.urls).toHaveLength(1);
    expect(server.live).toHaveLength(0);
    rt.close();
  });

  it("does not reconnect after close", async () => {
    const server = new FakeServer();
    const rt = client(server);
    rt.subscribe("t", () => {});
    await settle();
    rt.close();
    await settle(50);
    expect(server.urls).toHaveLength(1);
    expect(server.live).toHaveLength(0);
  });

  it("asks for a new token, not the cached one, after the server refuses it", async () => {
    const server = new FakeServer();
    const tokens = ["expired", "jwt"];
    const getToken = vi.fn(async () => tokens.shift() ?? null);
    const rt = client(server, { getToken });
    rt.subscribe("t", () => {});
    await settle(50);
    expect(getToken.mock.calls).toEqual([
      [{ fresh: false }],
      [{ fresh: true }],
    ]);
    expect(server.live[0]?.topics.has("t")).toBe(true);
    rt.close();
  });

  it("tries again later when no token can be had right now", async () => {
    const server = new FakeServer();
    const getToken = vi
      .fn<(o: { fresh: boolean }) => Promise<string | null>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue("jwt");
    const rt = client(server, { getToken });
    rt.subscribe("t", () => {});
    await settle(50);
    expect(server.urls).toHaveLength(2);
    expect(server.live[0]?.topics.has("t")).toBe(true);
    rt.close();
  });

  it("answers the server's ping", async () => {
    const server = new FakeServer();
    const rt = client(server);
    rt.subscribe("t", () => {});
    await settle();
    const socket = server.live[0];
    socket?.deliver({ type: "ping" });
    await settle();
    expect(socket?.sent.at(-1)).toEqual({ type: "pong" });
    rt.close();
  });

  it("reconnects when the connection goes silent", async () => {
    const server = new FakeServer();
    const rt = client(server, { silentAfterMs: 30 });
    rt.subscribe("t", () => {});
    await settle(80);
    // a dead connection never says so; the client gives up on it and dials again
    expect(server.urls.length).toBeGreaterThan(1);
    rt.close();
  });
});
