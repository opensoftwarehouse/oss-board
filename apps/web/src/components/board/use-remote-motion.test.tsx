import { QueryClient } from "@tanstack/react-query";
import { act, render } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiProviders, type Services } from "@/lib/api/context";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import type { RealtimeEvent } from "@/lib/realtime/types";
import { PICKUP_MS, useRemoteMotion } from "./use-remote-motion";

function Probe({ root }: { root: RefObject<HTMLDivElement | null> }) {
  useRemoteMotion(root, "p1");
  return null;
}

/** A card whose box moves from x=0 to x=300 between two measurements, as a move to another column does. */
function mount() {
  const bus = new MemoryBus();
  const api = new MockApi({ persistence: new MemoryPersistence() });
  const services: Services = { api, realtime: new MemoryRealtime(bus) };
  const server = new MemoryRealtime(bus);
  const root = createRef<HTMLDivElement>();
  render(
    <ApiProviders services={services} queryClient={new QueryClient()}>
      <div ref={root}>
        <div data-task-id="t1" />
      </div>
      <Probe root={root} />
    </ApiProviders>,
  );
  const card = root.current?.querySelector("[data-task-id]") as HTMLElement;
  const boxes = [
    { left: 0, top: 10 },
    { left: 300, top: 40 },
  ];
  card.getBoundingClientRect = () =>
    (boxes.length > 1 ? boxes.shift() : boxes[0]) as DOMRect;
  const animate = vi.fn();
  card.animate = animate;
  const publish = (event: Partial<RealtimeEvent>) =>
    act(() =>
      server.publish("project:p1", {
        id: "e1",
        actorId: "u1",
        type: "task.updated",
        version: 2,
        taskId: "t1",
        projectId: "p1",
        changes: { status: "done", rank: "a5" },
        ...event,
      } as RealtimeEvent),
    );
  return { publish, animate };
}

const frames = () =>
  act(async () => {
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 20));
  });

describe("useRemoteMotion", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });

  it("slides a card someone else moved from its old place to its new one", async () => {
    const { publish, animate } = mount();
    publish({});
    await frames();
    expect(animate).toHaveBeenCalledTimes(1);
    const [keyframes, options] = animate.mock.calls[0] ?? [];
    expect(keyframes[0]).toEqual({ translate: "-300px -30px" });
    expect(options.delay).toBe(0);
  });

  it("waits for an agent's cursor to pick the card up", async () => {
    const { publish, animate } = mount();
    publish({ agent: { name: "Claude", color: "orange", owner: "di0rio" } });
    await frames();
    expect(animate.mock.calls[0]?.[1].delay).toBe(PICKUP_MS);
  });

  it("leaves a card alone while someone drags it here", async () => {
    const { publish, animate } = mount();
    document.querySelector("[data-task-id]")?.setAttribute("data-dragging", "");
    publish({});
    await frames();
    expect(animate).not.toHaveBeenCalled();
  });

  it("leaves a card alone when only its title changed", async () => {
    const { publish, animate } = mount();
    publish({ changes: { title: "Renamed" } });
    await frames();
    expect(animate).not.toHaveBeenCalled();
  });
});
