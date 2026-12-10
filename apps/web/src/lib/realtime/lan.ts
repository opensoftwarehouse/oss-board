import type { PresenceTransport } from "./presence";

/**
 * Direct pointer links between browsers on one network (ADR 0023). WebRTC
 * data channels with no STUN or TURN server: only the machines' own
 * addresses are tried, so a link forms on a LAN and nowhere else. The API's
 * socket only introduces the peers (signalling); pointer updates then skip
 * the server. Pointers only: data always goes through the API, which checks
 * permissions and versions.
 */

type Channel = {
  readyState: string;
  send(data: string): void;
  close(): void;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
};

type Description = { type: string; sdp?: string } | null;
type Candidate = unknown;

/** The part of RTCPeerConnection the mesh uses; tests pass a fake. */
export interface PeerConnection {
  createDataChannel(label: string, options: object): Channel;
  createOffer(): Promise<Description>;
  createAnswer(): Promise<Description>;
  setLocalDescription(description: Description): Promise<void>;
  setRemoteDescription(description: Description): Promise<void>;
  addIceCandidate(candidate: Candidate): Promise<void>;
  readonly localDescription: Description;
  readonly remoteDescription: Description;
  onicecandidate: ((event: { candidate: Candidate | null }) => void) | null;
  ondatachannel: ((event: { channel: Channel }) => void) | null;
  close(): void;
}

type Signal = { sdp?: Description; candidate?: Candidate };

type Link = {
  pc: PeerConnection;
  channel: Channel | null;
  /** candidates that came before the remote description */
  early: Candidate[];
};

export class LanMesh {
  private links = new Map<string, Link>();
  /** peers the server showed on this board in LAN mode; nobody else may connect */
  private allowed = new Set<string>();
  private offSignal: () => void;

  constructor(
    private readonly transport: PresenceTransport,
    private readonly topic: string,
    /** a pointer state from a peer, by its tab id */
    private readonly onMessage: (clientId: string, state: unknown) => void,
    private readonly createPeer: () => PeerConnection = () =>
      // no ICE servers: host candidates only, which is what "LAN only" means
      new RTCPeerConnection({ iceServers: [] }) as unknown as PeerConnection,
  ) {
    this.offSignal = transport.onSignal(({ topic: t, from, data }) => {
      if (t === topic) void this.signal(from.clientId, data as Signal);
    });
  }

  /**
   * The board's peers that chose LAN mode, already known through the
   * server's presence: links form to new ones and close to those gone.
   * Signals from anyone else are ignored.
   */
  update(peers: readonly string[]) {
    const wanted = new Set(peers);
    this.allowed = wanted;
    for (const [id, link] of this.links) {
      if (!wanted.has(id)) this.drop(id, link);
    }
    for (const id of wanted) {
      // one side offers, the other answers: the lower tab id offers
      if (!this.links.has(id) && this.transport.clientId < id) {
        void this.offer(id);
      }
    }
  }

  /** Sends to every open link; returns the peers it reached. */
  send(state: unknown): Set<string> {
    const reached = new Set<string>();
    const text = JSON.stringify(state);
    for (const [id, link] of this.links) {
      if (link.channel?.readyState === "open") {
        link.channel.send(text);
        reached.add(id);
      }
    }
    return reached;
  }

  close() {
    this.offSignal();
    for (const [id, link] of this.links) this.drop(id, link);
  }

  private link(id: string): Link {
    const existing = this.links.get(id);
    if (existing) return existing;
    const pc = this.createPeer();
    const link: Link = { pc, channel: null, early: [] };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.transport.sendSignal(id, this.topic, { candidate });
    };
    pc.ondatachannel = ({ channel }) => this.attach(id, link, channel);
    this.links.set(id, link);
    return link;
  }

  private attach(id: string, link: Link, channel: Channel) {
    link.channel = channel;
    channel.onmessage = ({ data }) => {
      try {
        this.onMessage(id, JSON.parse(String(data)));
      } catch {
        // not ours
      }
    };
    // closed by either side: release the connection; the next update()
    // offers again if the peer is still on the board
    channel.onclose = () => this.drop(id, link);
  }

  private async offer(id: string) {
    const link = this.link(id);
    // unordered, no retransmits: a late pointer is worse than a lost one
    const channel = link.pc.createDataChannel("presence", {
      ordered: false,
      maxRetransmits: 0,
    });
    this.attach(id, link, channel);
    try {
      await link.pc.setLocalDescription(await link.pc.createOffer());
      this.transport.sendSignal(id, this.topic, {
        sdp: link.pc.localDescription,
      });
    } catch {
      this.drop(id, link);
    }
  }

  private async signal(id: string, data: Signal) {
    // only peers the server showed on this board, in LAN mode
    if (!this.allowed.has(id)) return;
    try {
      if (data.sdp?.type === "offer") {
        // the lower id offers; an offer the other way round is glare, ignored
        if (this.transport.clientId < id) return;
        // a peer that restarted offers again on a link we think is up
        const stale = this.links.get(id);
        if (stale?.pc.remoteDescription) this.drop(id, stale);
        const link = this.link(id);
        await link.pc.setRemoteDescription(data.sdp);
        await this.flush(link);
        await link.pc.setLocalDescription(await link.pc.createAnswer());
        this.transport.sendSignal(id, this.topic, {
          sdp: link.pc.localDescription,
        });
      } else if (data.sdp?.type === "answer") {
        const link = this.links.get(id);
        if (!link) return;
        await link.pc.setRemoteDescription(data.sdp);
        await this.flush(link);
      } else if (data.candidate) {
        // A candidate never opens a link: one that trickles in after its link
        // was dropped made a new one with no channel, and since a link
        // existed the offering side never offered again
        const link = this.links.get(id);
        if (!link) return;
        if (link.pc.remoteDescription) {
          await link.pc.addIceCandidate(data.candidate);
        } else {
          link.early.push(data.candidate);
        }
      }
    } catch {
      // a failed link just means pointers keep going through the server
      const link = this.links.get(id);
      if (link) this.drop(id, link);
    }
  }

  private async flush(link: Link) {
    for (const candidate of link.early.splice(0)) {
      await link.pc.addIceCandidate(candidate);
    }
  }

  private drop(id: string, link: Link) {
    link.channel?.close();
    link.pc.close();
    if (this.links.get(id) === link) this.links.delete(id);
  }
}
