import { describe, expect, it } from "vitest";
import {
  createDemoServices,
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
