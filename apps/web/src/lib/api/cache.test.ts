import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { RealtimeEvent, RealtimeEventBody } from "@/lib/realtime/types";
import { applyRealtimeEvent, keys, upsertFresh } from "./cache";
import { createSeed } from "./seed";
import type { Task } from "./types";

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

  it("patches card fields into the detail and refetches a changed description", () => {
    const target = tasksOf("p_oss").find((t) => t.id === "t_oss_9") as Task;
    const qc = clientWith([target]);
    qc.setQueryData(keys.task("t_oss_9"), { ...target, description: "old" });
    applyRealtimeEvent(
      qc,
      ev({
        type: "task.updated",
        version: target.version + 1,
        taskId: "t_oss_9",
        projectId: "p_oss",
        changes: { title: "renamed" },
        descriptionChanged: true,
      }),
    );
    expect(qc.getQueryData<Task[]>(keys.tasks("p_oss"))?.[0]).toMatchObject({
      title: "renamed",
      version: 2,
    });
    expect(qc.getQueryData(keys.task("t_oss_9"))).toMatchObject({
      title: "renamed",
      description: "old",
    });
    expect(qc.getQueryState(keys.task("t_oss_9"))?.isInvalidated).toBe(true);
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

  it("replaces an updated invite, so its use count shows", () => {
    const qc = new QueryClient();
    const invite = {
      id: "i_1",
      workspaceId: "w_oss",
      kind: "link" as const,
      githubHandle: null,
      role: "member" as const,
      token: "x",
      createdAt: "x",
      expiresAt: null,
      maxUses: 30,
      uses: 0,
    };
    qc.setQueryData(keys.invites("w_oss"), [invite]);
    // events carry no link: the cached one stays
    const { token: _, ...shown } = invite;
    applyRealtimeEvent(
      qc,
      ev({ type: "invite.updated", invite: { ...shown, uses: 1 } }),
    );
    expect(qc.getQueryData(keys.invites("w_oss"))).toEqual([
      { ...invite, uses: 1 },
    ]);

    // someone else's new invite has no link to show: fetch the list
    applyRealtimeEvent(
      qc,
      ev({ type: "invite.created", invite: { ...shown, id: "i_2" } }),
    );
    expect(qc.getQueryState(keys.invites("w_oss"))?.isInvalidated).toBe(true);
  });

  it("demo.reset invalidates everything", () => {
    const qc = clientWith(tasksOf("p_oss"));
    applyRealtimeEvent(qc, ev({ type: "demo.reset" }));
    expect(qc.getQueryState(keys.tasks("p_oss"))?.isInvalidated).toBe(true);
  });
});

describe("upsertFresh", () => {
  const base = tasksOf("p_oss")[0];
  it("adds a task the list lacks and replaces an older copy", () => {
    expect(upsertFresh([], base)).toEqual([base]);
    const newer = { ...base, title: "v2", version: 2 };
    expect(upsertFresh([base], newer)).toEqual([newer]);
  });

  it("keeps a copy that is already as new, so a slow response undoes nothing", () => {
    const current = { ...base, title: "from an event", version: 2 };
    const slow = { ...base, version: 1 };
    expect(upsertFresh([current], slow)).toEqual([current]);
  });
});

describe("applyRealtimeEvent for images", () => {
  it("fetches only the task whose images changed", () => {
    const qc = clientWith(tasksOf("p_oss"));
    const refetch = vi.spyOn(qc, "invalidateQueries");
    applyRealtimeEvent(
      qc,
      ev({ type: "task.attachments", taskId: "t_oss_2", projectId: "p_oss" }),
    );
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledWith({
      queryKey: keys.task("t_oss_2"),
      exact: true,
    });
  });
});
