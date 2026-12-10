import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiProviders, type Services } from "@/lib/api/context";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import { MemoryRealtime } from "@/lib/realtime/memory";
import type {
  PresenceMessage,
  PresenceTransport,
} from "@/lib/realtime/presence";
import { PresenceLayer, trackNode } from "./presence-layer";

// LAN mode loads its WebRTC code on demand; jsdom has no WebRTC to run it
vi.mock("@/lib/realtime/lan", () => ({
  LanMesh: class {
    update() {}
    send() {
      return new Set<string>();
    }
    close() {}
  },
}));

function fakeTransport() {
  const handlers = new Set<(m: PresenceMessage) => void>();
  const sent: { topic: string; state: unknown }[] = [];
  const transport: PresenceTransport = {
    clientId: "me",
    sendPresence: (topic, state) => sent.push({ topic, state }),
    onPresence(handler) {
      handlers.add(handler);
      return () => handlers.delete(handler);
    },
    sendSignal() {},
    onSignal: () => () => {},
  };
  const receive = (clientId: string, state: unknown) =>
    act(() => {
      for (const h of handlers) {
        h({
          topic: "project:p1",
          from: {
            clientId,
            userId: `u_${clientId}`,
            name: "Luan Silva",
            handle: "luan",
            avatarUrl: null,
          },
          state,
        });
      }
    });
  return { transport, sent, receive };
}

const pointer = (seq: number, extra = {}) => ({
  anchor: { task: "t1" },
  fx: 0.5,
  fy: 0.5,
  seq,
  skin: { color: "teal", shape: "ring", size: "l" },
  lan: false,
  ...extra,
});

function mount() {
  const fake = fakeTransport();
  const api = new MockApi({ persistence: new MemoryPersistence() });
  const services: Services = {
    api,
    realtime: new MemoryRealtime(),
    presence: fake.transport,
  };
  const root = createRef<HTMLDivElement>();
  const { unmount } = render(
    <ApiProviders services={services} queryClient={new QueryClient()}>
      <div ref={root} data-testid="board">
        <div data-task-id="t1" />
        <PresenceLayer root={root} projectId="p1" />
      </div>
    </ApiProviders>,
  );
  return { ...fake, unmount };
}

describe("PresenceLayer", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  it("shows a teammate's cursor in their skin and drops it when they leave", () => {
    const { receive } = mount();
    receive("tab-luan", pointer(1));
    expect(screen.getByText("Luan")).toBeTruthy();
    expect(document.querySelector("[data-peer] circle")).toBeTruthy(); // the ring
    receive("tab-luan", null);
    expect(screen.queryByText("Luan")).toBeNull();
  });

  it("ignores a malformed pointer instead of breaking everyone's cursors", () => {
    const { receive } = mount();
    receive("tab-bad", pointer(1, { anchor: "x" }));
    receive("tab-luan", pointer(1));
    expect(screen.getAllByText("Luan")).toHaveLength(1);
    expect(document.querySelectorAll("[data-peer]")).toHaveLength(1);
  });

  it("hides a cursor whose pointer left the board", () => {
    const { receive } = mount();
    receive("tab-luan", pointer(1));
    receive("tab-luan", pointer(2, { away: true }));
    expect(screen.queryByText("Luan")).toBeNull();
  });

  it("says where its own pointer is, relative to the card under it", () => {
    const { receive, sent } = mount();
    receive("tab-luan", pointer(1));
    const card = document.querySelector("[data-task-id]") as HTMLElement;
    card.getBoundingClientRect = () =>
      ({ left: 100, top: 0, width: 200, height: 40 }) as DOMRect;
    fireEvent.pointerMove(card, { clientX: 150, clientY: 30 });
    const moved = sent.at(-1)?.state as {
      anchor: unknown;
      fx: number;
      fy: number;
    };
    expect(moved.anchor).toEqual({ task: "t1" });
    expect(moved.fx).toBeCloseTo(0.25);
    expect(moved.fy).toBeCloseTo(0.75);
  });

  // A pointermove read layout (getBoundingClientRect) on every move, even
  // alone on the board where nothing is sent. Found in an audit, 2026-12-10.
  it("reads no layout for moves while alone on the board", () => {
    mount();
    const card = document.querySelector("[data-task-id]") as HTMLElement;
    const read = vi.spyOn(Element.prototype, "getBoundingClientRect");
    for (let i = 0; i < 20; i++) {
      fireEvent.pointerMove(card, { clientX: i, clientY: 1 });
    }
    expect(read).not.toHaveBeenCalled();
    read.mockRestore();
  });

  it("tells peers it can link directly as soon as LAN mode loads", async () => {
    localStorage.setItem("oss.cursors", JSON.stringify({ transport: "lan" }));
    vi.stubGlobal("RTCPeerConnection", class {});
    try {
      const { sent } = mount();
      // well before the 5 s keepalive would announce it
      await vi.waitFor(() =>
        expect(
          sent.some((m) => (m.state as { lan?: boolean } | null)?.lan),
        ).toBe(true),
      );
    } finally {
      localStorage.removeItem("oss.cursors");
      vi.unstubAllGlobals();
    }
  });

  it("says it left when the board closes", () => {
    const { sent, unmount } = mount();
    unmount();
    expect(sent.at(-1)).toEqual({ topic: "project:p1", state: null });
  });
});

// Regression: the ref kept every peer's cursor node after it unmounted, and
// each page load of a teammate is a new peer id, so a board left open grew
// the map without end. Found in an audit on 2026-12-10.
describe("trackNode", () => {
  it("forgets a cursor node once it unmounts", () => {
    const nodes = new Map<string, HTMLDivElement>();
    const ref = trackNode(nodes, "peer-1");
    ref(document.createElement("div"));
    expect(nodes.has("peer-1")).toBe(true);
    ref(null);
    expect(nodes.size).toBe(0);
  });
});
