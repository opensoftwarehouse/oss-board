import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { RealtimeEvent, RealtimeEventBody } from "@/lib/realtime/types";
import { applyRealtimeEvent, keys } from "./cache";
import { createSeed } from "./seed";
import type { Task, TaskDetail } from "./types";

const seed = createSeed();
const tasksOf = (projectId: string) =>
  seed.tasks.filter((t) => t.projectId === projectId);

let n = 0;
const ev = (body: RealtimeEventBody) =>
  ({ id: `e_${++n}`, actorId: "u_luan", ...body }) as RealtimeEvent;

const clientWith = (tasks: Task[]) => {
  const qc = new QueryClient();
  qc.setQueryData(keys.tasks("p_oss"), tasks);
  return qc;
};

describe("applyRealtimeEvent", () => {
  it("patches a created task into the cached list in rank order, without refetching", () => {
    const qc = clientWith(tasksOf("p_oss"));
    const refetch = vi.spyOn(qc, "invalidateQueries");
    const base = tasksOf("p_oss")[0];
    const task: Task = {
      ...base,
      id: "t_new",
      number: 99,
      identifier: "OSS-99",
      rank: "A",
    };
    applyRealtimeEvent(qc, ev({ type: "task.created", version: 1, task }));
    const list = qc.getQueryData<Task[]>(keys.tasks("p_oss")) ?? [];
    expect(list[0].id).toBe("t_new");
    expect(list).toHaveLength(13);
    expect(refetch).not.toHaveBeenCalled();
  });

  it("replaces an updated task by id and re-sorts a moved one", () => {
    const qc = clientWith(tasksOf("p_oss"));
    const target = tasksOf("p_oss").find((t) => t.id === "t_oss_9") as Task;
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.updated",
        version: target.version + 1,
        taskId: "t_oss_9",
        projectId: "p_oss",
        changes: { status: "done", rank: "a9" },
      }),
    );
    const list = qc.getQueryData<Task[]>(keys.tasks("p_oss")) ?? [];
    expect(list).toHaveLength(12);
    expect(list.find((t) => t.id === "t_oss_9")).toMatchObject({
      status: "done",
      rank: "a9",
    });
    const ranks = list.map((t) => t.rank);
    expect([...ranks].sort()).toEqual(ranks);
  });

  it("removes a deleted task", () => {
    const qc = clientWith(tasksOf("p_oss"));
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.deleted",
        version: 2,
        taskId: "t_oss_9",
        projectId: "p_oss",
      }),
    );
    const list = qc.getQueryData<Task[]>(keys.tasks("p_oss")) ?? [];
    expect(list.some((t) => t.id === "t_oss_9")).toBe(false);
  });

  it("ignores an update older than the cached task", () => {
    const target = tasksOf("p_oss").find((t) => t.id === "t_oss_9") as Task;
    const newer = { ...target, title: "newer", version: 3 };
    const qc = clientWith([newer]);
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.updated",
        version: 2,
        taskId: "t_oss_9",
        projectId: "p_oss",
        changes: { title: "late" },
      }),
    );
    expect(qc.getQueryData<Task[]>(keys.tasks("p_oss"))?.[0].title).toBe(
      "newer",
    );
  });

  it("keeps a changed description out of the list and puts it in the detail", () => {
    const target = tasksOf("p_oss").find((t) => t.id === "t_oss_9") as Task;
    const { description: _, ...card } = seed.tasks.find(
      (t) => t.id === "t_oss_9",
    ) as TaskDetail;
    const qc = clientWith([card]);
    qc.setQueryData(keys.task("t_oss_9"), { ...card, description: "old" });
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.updated",
        version: target.version + 1,
        taskId: "t_oss_9",
        projectId: "p_oss",
        changes: { description: "new", title: "renamed" },
      }),
    );
    const listed = qc.getQueryData<Task[]>(keys.tasks("p_oss"))?.[0];
    expect(listed).toMatchObject({ title: "renamed", version: 2 });
    expect(listed).not.toHaveProperty("description");
    expect(qc.getQueryData(keys.task("t_oss_9"))).toMatchObject({
      title: "renamed",
      description: "new",
      version: 2,
    });
  });

  it("drops an update to a task the list does not have", () => {
    const qc = clientWith([]);
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.updated",
        version: 5,
        taskId: "t_unknown",
        projectId: "p_oss",
        changes: { title: "x" },
      }),
    );
    expect(qc.getQueryData(keys.tasks("p_oss"))).toEqual([]);
  });

  it("ignores a delete older than the cached task", () => {
    const target = tasksOf("p_oss").find((t) => t.id === "t_oss_9") as Task;
    // restored after the delete, so the late delete must not remove it
    const qc = clientWith([{ ...target, version: 3 }]);
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.deleted",
        version: 2,
        taskId: "t_oss_9",
        projectId: "p_oss",
      }),
    );
    expect(qc.getQueryData<Task[]>(keys.tasks("p_oss"))).toHaveLength(1);
  });

  it("ignores lists that were never loaded", () => {
    const qc = new QueryClient();
    applyRealtimeEvent(
      qc,
      ev({ type: "task.created", version: 1, task: tasksOf("p_oss")[0] }),
    );
    expect(qc.getQueryData(keys.tasks("p_oss"))).toBeUndefined();
  });

  it("patches members", () => {
    const qc = new QueryClient();
    const members = [
      {
        id: "m_4",
        workspaceId: "w_oss",
        userId: "u_caio",
        role: "viewer" as const,
        joinedAt: "x",
        user: seed.users[3],
      },
    ];
    qc.setQueryData(keys.members("w_oss"), members);
    applyRealtimeEvent(
      qc,
      ev({ type: "member.updated", member: { ...members[0], role: "admin" } }),
    );
    expect(
      qc.getQueryData<typeof members>(keys.members("w_oss"))?.[0].role,
    ).toBe("admin");
    applyRealtimeEvent(
      qc,
      ev({ type: "member.removed", membershipId: "m_4", workspaceId: "w_oss" }),
    );
    expect(qc.getQueryData<typeof members>(keys.members("w_oss"))).toEqual([]);
  });

  it("demo.reset invalidates everything", () => {
    const qc = clientWith(tasksOf("p_oss"));
    applyRealtimeEvent(qc, ev({ type: "demo.reset" }));
    expect(qc.getQueryState(keys.tasks("p_oss"))?.isInvalidated).toBe(true);
  });
});
