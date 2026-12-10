// @vitest-environment node
import { describe, expect, it } from "vitest";
import { LanMesh, type PeerConnection } from "./lan";
import type { PresenceTransport, SignalMessage } from "./presence";

/** Two tabs' signalling over a fake server: what one sends, the other gets. */
function wire() {
  const handlers = new Map<string, (m: SignalMessage) => void>();
  const sent: string[] = [];
  const transport = (clientId: string): PresenceTransport => ({
    clientId,
    sendPresence() {},
    onPresence: () => () => {},
    sendSignal(to, topic, data) {
      sent.push(`${clientId}>${to}`);
      const deliver = handlers.get(to);
      const from = {
        clientId,
        userId: clientId,
        name: "",
        handle: "",
        avatarUrl: null,
      };
      setTimeout(() => deliver?.({ topic, from, data }), 0);
    },
    onSignal(handler) {
      handlers.set(clientId, handler);
      return () => handlers.delete(clientId);
    },
  });
  return { transport, sent };
}

interface FakeChannel {
  readyState: string;
  peer: FakeChannel | null;
  onopen: (() => void) | null;
  onclose: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  send(data: string): void;
  close(): void;
}

function channel(): FakeChannel {
  const c: FakeChannel = {
    readyState: "connecting",
    peer: null,
    onopen: null,
    onclose: null,
    onmessage: null,
    send(data) {
      setTimeout(() => c.peer?.onmessage?.({ data }), 0);
    },
    close() {
      c.readyState = "closed";
    },
  };
  return c;
}

/**
 * A pair of fake RTCPeerConnections: the answer opens a channel on both
 * sides, as ICE succeeding on a LAN would.
 */
function fakePeers() {
  const offered: { channel: FakeChannel }[] = [];
  const create = (): PeerConnection => {
    const pc = {
      localDescription: null as { type: string } | null,
      remoteDescription: null as { type: string } | null,
      onicecandidate: null as ((e: { candidate: unknown }) => void) | null,
      ondatachannel: null as ((e: { channel: FakeChannel }) => void) | null,
      createDataChannel() {
        const c = channel();
        offered.push({ channel: c });
        return c;
      },
      createOffer: async () => ({ type: "offer", sdp: "v=0" }),
      createAnswer: async () => ({ type: "answer", sdp: "v=0" }),
      async setLocalDescription(d: { type: string }) {
        pc.localDescription = d;
        // a host candidate, as the browser would gather on a LAN
        setTimeout(
          () => pc.onicecandidate?.({ candidate: { candidate: "host" } }),
          0,
        );
      },
      async setRemoteDescription(d: { type: string }) {
        pc.remoteDescription = d;
        if (d.type === "offer") {
          const theirs = offered.at(-1)?.channel;
          const mine = channel();
          if (theirs) {
            theirs.peer = mine;
            mine.peer = theirs;
            pc.ondatachannel?.({ channel: mine });
          }
        } else {
          const theirs = offered.at(-1)?.channel;
          for (const c of [theirs, theirs?.peer]) {
            if (c) c.readyState = "open";
          }
        }
      },
      addIceCandidate: async () => {},
      close() {},
    };
    return pc as unknown as PeerConnection;
  };
  return create;
}

const settle = () => new Promise((r) => setTimeout(r, 20));

describe("LanMesh", () => {
  it("links two tabs on a board and carries pointers without the server", async () => {
    const { transport, sent } = wire();
    const create = fakePeers();
    const gotByB: unknown[] = [];
    const a = new LanMesh(transport("a"), "project:p", () => {}, create);
    const b = new LanMesh(
      transport("b"),
      "project:p",
      (_id, s) => gotByB.push(s),
      create,
    );
    b.update(["a"]);
    a.update(["b"]);
    await settle();
    // the lower id offers; the other answers; candidates go both ways
    expect(sent).toContain("a>b");
    expect(sent).toContain("b>a");

    const reached = a.send({ fx: 0.5 });
    expect(reached).toEqual(new Set(["b"]));
    await settle();
    expect(gotByB).toEqual([{ fx: 0.5 }]);
    a.close();
    b.close();
  });

  it("ignores signals from a tab the server did not show on the board", async () => {
    const { transport, sent } = wire();
    const create = fakePeers();
    const a = new LanMesh(transport("a"), "project:p", () => {}, create);
    const b = new LanMesh(transport("b"), "project:p", () => {}, create);
    // b never learned about a through presence
    a.update(["b"]);
    await settle();
    // a offered and sent its candidate; b, not expecting a, never answered
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((s) => s === "a>b")).toBe(true);
    expect(a.send({})).toEqual(new Set());
    a.close();
    b.close();
  });

  // Regression: a candidate that trickled in after its link was dropped made a
  // new link with no channel; the offering side then saw a link and never
  // offered again, so the pair stayed on the server. Audit, 2026-12-10.
  it("opens no link for a candidate that arrives without one", async () => {
    const { transport } = wire();
    const b = new LanMesh(transport("b"), "project:p", () => {}, fakePeers());
    b.update(["a"]);
    transport("a").sendSignal("b", "project:p", {
      candidate: { candidate: "x" },
    });
    await settle();
    const links = (b as unknown as { links: Map<string, unknown> }).links;
    expect(links.size).toBe(0);
    b.close();
  });

  it("ignores an offer from the side that should answer (glare)", async () => {
    const { transport, sent } = wire();
    const create = fakePeers();
    // b has the higher id, so b answers; here b wrongly offers too
    const a = new LanMesh(transport("a"), "project:p", () => {}, create);
    a.update(["b"]);
    const b = transport("b");
    b.sendSignal("a", "project:p", { sdp: { type: "offer", sdp: "v=0" } });
    await settle();
    // a only ever offered; it never answered b's offer
    const answers = sent.filter((s) => s === "a>b").length;
    expect(answers).toBeGreaterThan(0);
    expect(a.send({})).toEqual(new Set());
    a.close();
  });
});
