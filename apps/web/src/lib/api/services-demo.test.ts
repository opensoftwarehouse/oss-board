import { describe, expect, it } from "vitest";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import type { PresenceMessage } from "@/lib/realtime/presence";
import { type RealtimeEvent, topics } from "@/lib/realtime/types";
import {
  createDemoServices,
  createIsolatedDemoPair,
  createIsolatedDemoServices,
} from "./services-demo";

const firstProject = async (
  s: ReturnType<typeof createIsolatedDemoServices>,
) => {
  const [workspace] = await s.api.listWorkspaces();
  const [project] = await s.api.listProjects(workspace.id);
  return project;
};

describe("createIsolatedDemoServices", () => {
  it("seeds a demo of its own, with the demo controls", async () => {
    const s = createIsolatedDemoServices();
    expect(s.demo).toBeDefined();
    const tasks = await s.api.listTasks((await firstProject(s)).id);
    expect(tasks.length).toBeGreaterThan(0);
  });

  it("keeps what it writes to itself", async () => {
    window.localStorage.clear();
    const a = createIsolatedDemoServices();
    const b = createIsolatedDemoServices();
    const project = await firstProject(a);
    const before = (await b.api.listTasks(project.id)).length;

    await a.api.createTask(project.id, { title: "Only in a" });

    expect((await a.api.listTasks(project.id)).length).toBe(before + 1);
    expect((await b.api.listTasks(project.id)).length).toBe(before);
    // and never into the visitor's saved demo
    expect(window.localStorage.getItem("oss.demo.v1")).toBeNull();
  });

  it("does not share a database with the app's demo", async () => {
    window.localStorage.clear();
    const app = createDemoServices();
    const isolated = createIsolatedDemoServices();
    const project = await firstProject(isolated);
    await isolated.api.createTask(project.id, { title: "Landing only" });

    const titles = (await app.api.listTasks(project.id)).map((t) => t.title);
    expect(titles).not.toContain("Landing only");
  });
});

describe("createIsolatedDemoPair", () => {
  it("shares one database, and each client hears the other", async () => {
    window.localStorage.clear();
    const bus = new MemoryBus();
    const [a, b] = createIsolatedDemoPair(bus);
    const project = await firstProject(a);
    const heardByB: RealtimeEvent[] = [];
    b.realtime.subscribe(topics.project(project.id), (e) => heardByB.push(e));
    const watcher: RealtimeEvent[] = [];
    new MemoryRealtime(bus).subscribe(topics.project(project.id), (e) =>
      watcher.push(e),
    );

    await a.api.createTask(project.id, { title: "From a" });

    const titles = (await b.api.listTasks(project.id)).map((t) => t.title);
    expect(titles).toContain("From a");
    expect(heardByB.map((e) => e.type)).toContain("task.created");
    expect(watcher.map((e) => e.type)).toContain("task.created");
    expect(window.localStorage.getItem("oss.demo.v1")).toBeNull();
  });

  it("shows each client's pointer to the other, under its name", async () => {
    const [a, b] = createIsolatedDemoPair(new MemoryBus(), ["Ana", "Bia"]);
    const heardByB: PresenceMessage[] = [];
    const heardByA: PresenceMessage[] = [];
    b.presence?.onPresence((m) => heardByB.push(m));
    a.presence?.onPresence((m) => heardByA.push(m));

    a.presence?.sendPresence("project:p", { fx: 0.5 });
    await Promise.resolve();

    expect(heardByB).toEqual([
      expect.objectContaining({
        topic: "project:p",
        state: { fx: 0.5 },
        from: expect.objectContaining({ name: "Ana" }),
      }),
    ]);
    expect(heardByA).toEqual([]);
  });

  it("is a demo apart from any other pair", async () => {
    const [a] = createIsolatedDemoPair();
    const [other] = createIsolatedDemoPair();
    const project = await firstProject(a);
    await a.api.createTask(project.id, { title: "Pair one only" });

    const titles = (await other.api.listTasks(project.id)).map((t) => t.title);
    expect(titles).not.toContain("Pair one only");
  });
});
