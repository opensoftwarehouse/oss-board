import type {
  PresenceMessage,
  PresenceTransport,
  SignalMessage,
} from "./presence";
import type {
  Realtime,
  RealtimeEvent,
  RealtimeHandler,
  ResyncListener,
} from "./types";

/** The part of the browser's WebSocket this client uses; tests pass a fake. */
export interface SocketLike {
  send(data: string): void;
  close(code?: number): void;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
}

export interface WebSocketRealtimeOptions {
  /** Read when connecting, so nothing touches `location` during SSR. */
  url: () => string;
  /**
   * The JWT, or null when signed out (ADR 0021). `fresh` skips any cache:
   * the server refused the last one.
   */
  getToken: (options: { fresh: boolean }) => Promise<string | null>;
  /** The id this tab sends as `X-Client-Id`; the server skips its echo. */
  clientId: string;
  createSocket?: (url: string) => SocketLike;
  /** Milliseconds to wait before reconnect attempt `n` (0-based). */
  backoff?: (attempt: number) => number;
  /** Silence after which the connection counts as dead; the server pings every 25 s. */
  silentAfterMs?: number;
}

/** The server's close code for a refused token (crates/api/src/routes/ws.rs). */
const CLOSE_UNAUTHORIZED = 4401;

/** Doubling from 0.5 s up to 15 s, with jitter so a restarted API is not hit by every tab at once. */
function defaultBackoff(attempt: number) {
  const ceiling = Math.min(15_000, 500 * 2 ** attempt);
  return ceiling / 2 + Math.random() * (ceiling / 2);
}

type ServerMessage =
  | { type: "ready"; clientId?: string | null }
  | { type: "subscribed"; topic: string }
  | { type: "event"; topic: string; event: RealtimeEvent }
  | { type: "refused"; topic: string }
  | { type: "resync" }
  | { type: "ping" }
  | ({ type: "presence" } & PresenceMessage)
  | ({ type: "signal" } & SignalMessage);

/**
 * Realtime over the API's `/api/ws` (ADR 0003). The server publishes every
 * data event after its write commits; a client only listens. It connects on
 * the first subscribe, signs in with its first message, and reconnects with
 * backoff; the server also closes every socket after a while, so access is
 * checked again. `onResync` listeners refetch whenever events may have been
 * missed: once a topic's events start flowing (what was loaded before may be
 * older), and when the server says it dropped some.
 */
export class WebSocketRealtime implements Realtime, PresenceTransport {
  private handlers = new Map<string, Set<RealtimeHandler>>();
  private resyncListeners = new Set<ResyncListener>();
  private presenceHandlers = new Set<(message: PresenceMessage) => void>();
  private signalHandlers = new Set<(message: SignalMessage) => void>();
  private socket: SocketLike | null = null;
  /** Signed in and accepting subscribe messages. */
  private ready = false;
  /** The server refused the last token; ask for a new one, not the cached copy. */
  private freshToken = false;
  private attempt = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private silenceTimer: ReturnType<typeof setTimeout> | undefined;
  /** Topics to refetch at the next coalesced resync; null means everything. */
  private resyncTopics: Set<string> | null | undefined;
  private closed = false;
  private readonly createSocket: (url: string) => SocketLike;
  private readonly backoff: (attempt: number) => number;
  private readonly silentAfterMs: number;

  constructor(private readonly options: WebSocketRealtimeOptions) {
    this.createSocket =
      options.createSocket ??
      ((url) => new WebSocket(url) as unknown as SocketLike);
    this.backoff = options.backoff ?? defaultBackoff;
    this.silentAfterMs = options.silentAfterMs ?? 60_000;
  }

  /**
   * A no-op: data events come from the server after the write commits, never
   * from a client, so no browser can announce a change it did not make.
   */
  publish() {}

  subscribe(topic: string, handler: RealtimeHandler) {
    let handlers = this.handlers.get(topic);
    if (!handlers) {
      handlers = new Set();
      this.handlers.set(topic, handlers);
      if (this.ready) this.send({ type: "subscribe", topic });
    }
    handlers.add(handler);
    this.connect();
    const own = handlers;
    return () => {
      own.delete(handler);
      if (own.size === 0 && this.handlers.get(topic) === own) {
        this.handlers.delete(topic);
        if (this.ready) this.send({ type: "unsubscribe", topic });
      }
    };
  }

  /** The id peers address this tab by: the server scopes it under the user. */
  get clientId() {
    return this.peerId ?? this.options.clientId;
  }

  private peerId: string | null = null;

  sendPresence(topic: string, state: unknown) {
    if (this.ready)
      this.socket?.send(JSON.stringify({ type: "presence", topic, state }));
  }

  onPresence(handler: (message: PresenceMessage) => void) {
    this.presenceHandlers.add(handler);
    return () => {
      this.presenceHandlers.delete(handler);
    };
  }

  sendSignal(to: string, topic: string, data: unknown) {
    if (this.ready) {
      this.socket?.send(JSON.stringify({ type: "signal", to, topic, data }));
    }
  }

  onSignal(handler: (message: SignalMessage) => void) {
    this.signalHandlers.add(handler);
    return () => {
      this.signalHandlers.delete(handler);
    };
  }

  /** Called when the cache may have missed events and should refetch. */
  onResync(listener: ResyncListener) {
    this.resyncListeners.add(listener);
    return () => {
      this.resyncListeners.delete(listener);
    };
  }

  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    clearTimeout(this.silenceTimer);
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    socket?.close(1000);
    this.handlers.clear();
    this.resyncListeners.clear();
    this.presenceHandlers.clear();
    this.signalHandlers.clear();
  }

  private connect() {
    if (this.closed || this.socket || this.retryTimer !== undefined) return;
    // every handler left while a retry waited: nothing to listen to
    if (this.handlers.size === 0) return;
    const socket = this.createSocket(this.options.url());
    this.socket = socket;
    this.watch(socket);
    socket.onopen = () => {
      const fresh = this.freshToken;
      this.options
        .getToken({ fresh })
        .then((token) => {
          if (this.socket !== socket) return;
          if (!token) {
            // signed out: HttpApi sends the user to /login. Retrying would
            // spin; the next subscribe tries again.
            this.socket = null;
            clearTimeout(this.silenceTimer);
            socket.close(1000);
            return;
          }
          this.freshToken = false;
          socket.send(
            JSON.stringify({
              type: "auth",
              token,
              clientId: this.options.clientId,
            }),
          );
        })
        // no token right now (network): this socket is useless, try again later
        .catch(() => this.drop(socket));
    };
    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      this.watch(socket);
      this.receive(socket, event.data);
    };
    socket.onclose = (event) => {
      if (event.code === CLOSE_UNAUTHORIZED) this.freshToken = true;
      if (this.socket === socket) this.drop(socket);
    };
  }

  /** Forgets a socket and schedules a reconnect. */
  private drop(socket: SocketLike) {
    if (this.socket !== socket) return;
    this.socket = null;
    this.ready = false;
    clearTimeout(this.silenceTimer);
    socket.close();
    this.retry();
  }

  /**
   * Restarts the silence countdown. A connection killed by sleep or a NAT
   * never fires `close`; without this the board would stop updating quietly.
   */
  private watch(socket: SocketLike) {
    clearTimeout(this.silenceTimer);
    this.silenceTimer = setTimeout(() => this.drop(socket), this.silentAfterMs);
  }

  private retry() {
    if (this.closed || this.handlers.size === 0) return;
    const delay = this.backoff(this.attempt);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      this.connect();
    }, delay);
  }

  private receive(socket: SocketLike, data: unknown) {
    let message: ServerMessage;
    try {
      message = JSON.parse(String(data)) as ServerMessage;
    } catch {
      return;
    }
    switch (message.type) {
      case "ready": {
        this.ready = true;
        this.peerId = message.clientId ?? null;
        this.attempt = 0;
        for (const topic of this.handlers.keys()) {
          this.send({ type: "subscribe", topic });
        }
        return;
      }
      case "subscribed":
        this.resync(message.topic);
        return;
      case "ping":
        socket.send(JSON.stringify({ type: "pong" }));
        return;
      case "presence":
        for (const handler of this.presenceHandlers) handler(message);
        return;
      case "signal":
        for (const handler of this.signalHandlers) handler(message);
        return;
      case "event": {
        // a copy of the set: a handler may unsubscribe while this loop runs
        for (const handler of [...(this.handlers.get(message.topic) ?? [])]) {
          handler(message.event);
        }
        return;
      }
      case "resync":
        this.resync();
        return;
      // "refused": a topic this user may not read (or the demo's); nothing arrives on it
    }
  }

  /**
   * Coalesced: subscribing to every topic of a board asks for one refetch,
   * not one each. A subscribe names its topic, so only that topic's data
   * refetches; a "resync" from the server names none, so everything does.
   */
  private resync(topic?: string) {
    const first = this.resyncTopics === undefined;
    if (topic === undefined) this.resyncTopics = null;
    else if (this.resyncTopics !== null) {
      this.resyncTopics = new Set(this.resyncTopics).add(topic);
    }
    if (!first) return;
    setTimeout(() => {
      const pending = this.resyncTopics;
      this.resyncTopics = undefined;
      if (this.closed) return;
      const topics = pending ? [...pending] : null;
      for (const listener of this.resyncListeners) listener(topics);
    }, 0);
  }

  private send(message: { type: "subscribe" | "unsubscribe"; topic: string }) {
    this.socket?.send(JSON.stringify(message));
  }
}

/** A random tab id. Not `crypto.randomUUID`, which needs a secure context and fails over plain http on the LAN. */
export function newClientId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
