/**
 * Presence (ADR 0023): where other people's pointers are on a board. Never
 * stored and never versioned: a lost update is replaced by the next one.
 */

/** Who a presence or signal message comes from, as the server names them. */
export type Peer = {
  /** One browser tab */
  clientId: string;
  userId: string;
  name: string;
  handle: string;
  avatarUrl: string | null;
};

export type PresenceMessage = {
  topic: string;
  from: Peer;
  /** null: the tab left the board */
  state: unknown;
};

export type SignalMessage = { topic: string; from: Peer; data: unknown };

/** The channel presence travels on; the API's WebSocket implements it. */
export interface PresenceTransport {
  /** This tab's id, the one peers address signals to */
  readonly clientId: string;
  /** Relayed to the topic's other tabs; null says this tab left. Dropped while offline. */
  sendPresence(topic: string, state: unknown): void;
  onPresence(handler: (message: PresenceMessage) => void): () => void;
  /** A WebRTC offer, answer or candidate for one peer (LAN mode) */
  sendSignal(to: string, topic: string, data: unknown): void;
  onSignal(handler: (message: SignalMessage) => void): () => void;
}
