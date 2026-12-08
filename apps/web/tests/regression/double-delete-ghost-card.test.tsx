// Bug: deleting a task another tab had already deleted brought it back.
// Symptom: two tabs deleted the same card; the second got a 404, its rollback
// put the card back on the board, and an error toast claimed the delete failed.
// Fixed in: fix(web) commit "make deleting a deleted task a no-op".
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDeleteTask } from "@/lib/api/hooks";
import type { Task } from "@/lib/api/types";
import { find, loaded, setup } from "../hooks-harness";

describe("regression: double-delete-ghost-card", () => {
  it("keeps the card gone when the server already deleted it", async () => {
    const { qc, wrapper, api } = setup(0);
    await loaded(wrapper);
    const task = find(qc, "t_oss_2") as Task;
    await api.deleteTask("t_oss_2"); // the other tab
    const { result } = renderHook(() => useDeleteTask("p_oss"), { wrapper });

    act(() => result.current.mutate(task));
    await waitFor(() => expect(result.current.isIdle).toBe(false));
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current.isSuccess).toBe(true);
    expect(find(qc, "t_oss_2")).toBeUndefined();
  });
});
