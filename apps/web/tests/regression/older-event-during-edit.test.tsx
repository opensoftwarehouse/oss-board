// Bug: an event from someone else, older than my in-flight edit, replaced the
// field I was editing, and my edit's success never put my value back.
// Symptom: the cache held v1; my title edit committed as v3 while their v2
// event landed first and replaced the title. The answer only bumped the
// version (my own event is never echoed back), so I saw their title while the
// server held mine until a refetch. Found in an audit on 2026-12-10.
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { applyRealtimeEvent } from "@/lib/api/cache";
import { useUpdateTask } from "@/lib/api/hooks";
import { find, loaded, setup } from "../hooks-harness";

describe("regression: older-event-during-edit", () => {
  it("shows the server's value of the field once the edit lands", async () => {
    const { qc, wrapper, api } = setup(100);
    await loaded(wrapper);
    const start = find(qc, "t_oss_2")?.version ?? 0;
    const { result } = renderHook(() => useUpdateTask("p_oss"), { wrapper });
    // their write commits first; its event reaches this tab late
    await api.updateTask("t_oss_2", { title: "Theirs" });

    act(() =>
      result.current.mutate({ id: "t_oss_2", patch: { title: "Mine" } }),
    );
    await waitFor(() => expect(find(qc, "t_oss_2")?.title).toBe("Mine"));
    // their write, committed before mine, arrives while mine is in flight
    applyRealtimeEvent(qc, {
      id: "e_theirs",
      actorId: "u_luan",
      type: "task.updated",
      version: start + 1,
      taskId: "t_oss_2",
      projectId: "p_oss",
      changes: { title: "Theirs" },
    });
    expect(find(qc, "t_oss_2")?.title).toBe("Theirs");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(find(qc, "t_oss_2")?.title).toBe("Mine");
  });
});
