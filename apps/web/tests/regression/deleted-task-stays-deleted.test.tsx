// Bug: a deleted card came back. A late task.created (transports may reorder,
// ADR 0003) or a refetch that started before the delete put it back, because
// nothing remembered the delete once the card had left the cache.
// Found in an audit on 2026-12-10.
import { describe, expect, it } from "vitest";
import { applyRealtimeEvent, keys, mergeFetched } from "@/lib/api/cache";
import { cached, find, loaded, setup } from "../hooks-harness";

describe("regression: deleted-task-stays-deleted", () => {
  it("ignores a late create and a stale refetch after a delete", async () => {
    const { qc, wrapper } = setup(0);
    await loaded(wrapper);
    const task = find(qc, "t_oss_2");
    if (!task) throw new Error("seed changed");
    applyRealtimeEvent(qc, {
      id: "e_del",
      actorId: "u_luan",
      type: "task.deleted",
      version: task.version + 1,
      taskId: task.id,
      projectId: "p_oss",
    });
    expect(find(qc, task.id)).toBeUndefined();

    applyRealtimeEvent(qc, {
      id: "e_late",
      actorId: "u_luan",
      type: "task.created",
      version: task.version,
      task,
    });
    expect(find(qc, task.id)).toBeUndefined();

    const stale = mergeFetched(qc, cached(qc), [...cached(qc), task]);
    expect(stale.some((t) => t.id === task.id)).toBe(false);

    // a restore is a newer write and does come back
    const restored = { ...task, version: task.version + 2 };
    applyRealtimeEvent(qc, {
      id: "e_restore",
      actorId: "u_luan",
      type: "task.created",
      version: restored.version,
      task: restored,
    });
    expect(qc.getQueryData<unknown[]>(keys.tasks("p_oss"))).toContainEqual(
      restored,
    );
  });
});

describe("regression: deleted-task-stays-deleted, after a demo reset", () => {
  // Found in review: the reseeded tasks restart at low versions, and the
  // deletes remembered before the reset hid them until a page reload.
  it("forgets deletes when the demo database is replaced", async () => {
    const { qc, wrapper } = setup(0);
    await loaded(wrapper);
    const task = find(qc, "t_oss_2");
    if (!task) throw new Error("seed changed");
    applyRealtimeEvent(qc, {
      id: "e_del2",
      actorId: "u_luan",
      type: "task.deleted",
      version: task.version + 1,
      taskId: task.id,
      projectId: "p_oss",
    });
    applyRealtimeEvent(qc, {
      id: "e_reset",
      actorId: "u_luan",
      type: "demo.reset",
    });
    const merged = mergeFetched(qc, [], [task]);
    expect(merged).toEqual([task]);
  });

  it("keeps a card still being created when a refetch lands", () => {
    const { qc } = setup(0);
    const temp = {
      ...(cached(qc)[0] ?? {}),
      id: "tmp_1",
      rank: "a0",
      version: 0,
    };
    const merged = mergeFetched(qc, [temp as never], []);
    expect(merged.map((t) => t.id)).toEqual(["tmp_1"]);
  });
});
