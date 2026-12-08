import { describe, expect, it } from "vitest";
import type { Label, Task } from "@/lib/api/types";
import { planAction } from "./plan";

const task = (id: string, status: Task["status"], extra: Partial<Task> = {}) =>
  ({
    id,
    projectId: "p",
    number: 1,
    identifier: id,
    title: id,
    description: "",
    status,
    priority: "none",
    labelIds: [],
    assigneeId: null,
    rank: "a0",
    version: 1,
    createdAt: "",
    updatedAt: "",
    ...extra,
  }) satisfies Task;
const bug: Label = { id: "l_bug", workspaceId: "w", name: "Bug", color: "red" };

describe("planAction", () => {
  it("skips done, pending and busy tasks, and moves one column forward", () => {
    const tasks = [
      task("done", "done"),
      task("tmp_1", "todo"),
      task("busy", "todo"),
      task("free", "review"),
    ];
    // high roll: neither label nor priority, so a move
    for (let i = 0; i < 20; i++) {
      const action = planAction(tasks, [], new Set(["busy"]), () => 0.99);
      expect(action).toEqual({ kind: "move", task: tasks[3], to: "done" });
    }
  });

  it("adds a missing label on a low roll and returns null with nothing free", () => {
    const tasks = [task("a", "backlog")];
    expect(planAction(tasks, [bug], new Set(), () => 0)).toMatchObject({
      kind: "label",
      label: bug,
    });
    expect(planAction(tasks, [bug], new Set(["a"]))).toBeNull();
  });
});
