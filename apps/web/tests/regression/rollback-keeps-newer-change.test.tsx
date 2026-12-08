// Bug: a failed edit rolled the whole card back to its snapshot.
// Symptom: while my title edit was in flight, another client moved the card;
// my edit failed and the card jumped back to its old column, though the move
// had been saved. The rollback restored every field, not only the ones the
// edit touched, and the other client's event was never applied again.
// Fixed in: fix(web) commit "keep the task panel and failed edits in step with
// newer changes".
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { applyRealtimeEvent } from "@/lib/api/cache";
import { useUpdateTask } from "@/lib/api/hooks";
import { find, loaded, setup } from "../hooks-harness";

describe("regression: rollback-keeps-newer-change", () => {
  it("undoes only the failed edit's fields and keeps a newer event", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const before = find(qc, "t_oss_2");
    const { result } = renderHook(() => useUpdateTask("p_oss"), { wrapper });

    api.failNext("updateTask");
    act(() =>
      result.current.mutate({ id: "t_oss_2", patch: { title: "Mine" } }),
    );
    await waitFor(() => expect(find(qc, "t_oss_2")?.title).toBe("Mine"));
    applyRealtimeEvent(qc, {
      id: "e_theirs",
      actorId: "u_luan",
      type: "task.updated",
      version: 2,
      taskId: "t_oss_2",
      projectId: "p_oss",
      changes: { status: "done" },
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(find(qc, "t_oss_2")).toMatchObject({
      title: before?.title,
      status: "done",
      version: 2,
    });
  });
});
