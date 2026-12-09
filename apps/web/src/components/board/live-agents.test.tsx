import { QueryClient } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiProviders, type Services } from "@/lib/api/context";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import type { Task } from "@/lib/api/types";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import type { RealtimeEvent } from "@/lib/realtime/types";
import { LiveAgentLayer } from "./live-agents";

const task = {
  id: "t1",
  projectId: "p1",
  identifier: "HAH-1",
} as unknown as Task;

const claude = { name: "Claude", color: "orange", owner: "di0rio" } as const;

function mount() {
  const bus = new MemoryBus();
  const api = new MockApi({ persistence: new MemoryPersistence() });
  const services: Services = { api, realtime: new MemoryRealtime(bus) };
  // the API's side of the wire
  const server = new MemoryRealtime(bus);
  const root = createRef<HTMLDivElement>();
  render(
    <ApiProviders services={services} queryClient={new QueryClient()}>
      <div ref={root}>
        <div data-task-id="t1" />
        <LiveAgentLayer root={root} projectId="p1" tasks={[task]} />
      </div>
    </ApiProviders>,
  );
  return (event: Partial<RealtimeEvent>) =>
    act(() =>
      server.publish("project:p1", {
        id: `e_${Math.random()}`,
        actorId: "u_di0rio",
        type: "task.updated",
        version: 2,
        taskId: "t1",
        projectId: "p1",
        changes: { status: "done" },
        ...event,
      } as RealtimeEvent),
    );
}

const cursors = () => document.querySelectorAll("[data-agent]");

describe("LiveAgentLayer", () => {
  // jsdom has no matchMedia; the layer asks it about reduced motion
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the agent that made a write, who it acts for and what it did", () => {
    const publish = mount();
    publish({ agent: claude });
    expect(screen.getByText("Claude")).toBeTruthy();
    // the name is self-declared; the owner beside it comes from the server
    expect(screen.getByText("· @di0rio")).toBeTruthy();
    expect(screen.getByText("moved HAH-1")).toBeTruthy();
  });

  it("draws nothing for a person's own write", () => {
    const publish = mount();
    publish({});
    expect(cursors()).toHaveLength(0);
  });

  it("removes a cursor once its agent has been quiet", () => {
    vi.useFakeTimers();
    const publish = mount();
    publish({ agent: claude });
    expect(cursors()).toHaveLength(1);
    act(() => vi.advanceTimersByTime(6000 + 200));
    expect(cursors()).toHaveLength(0);
  });

  it("keeps at most 8 cursors however many names a token invents", () => {
    const publish = mount();
    for (let i = 0; i < 20; i++) {
      publish({ agent: { ...claude, name: `bot-${i}` } });
    }
    expect(cursors()).toHaveLength(8);
    // the latest ones stay
    expect(screen.getByText("bot-19")).toBeTruthy();
    expect(screen.queryByText("bot-0")).toBeNull();
  });

  it("names a deleted task it can no longer see", () => {
    const publish = mount();
    publish({
      agent: claude,
      type: "task.deleted",
      taskId: "t1",
    } as Partial<RealtimeEvent>);
    expect(screen.getByText("deleted HAH-1")).toBeTruthy();
  });
});
