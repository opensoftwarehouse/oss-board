// Bug: a failed label rename, role change, member removal, invite or token
// revoke put the whole list snapshot back, erasing items that realtime events
// added or changed while the request was in flight.
// Found in an audit on 2026-12-10.
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { applyRealtimeEvent, keys } from "@/lib/api/cache";
import { useLabels, useUpdateLabel } from "@/lib/api/hooks";
import type { Label } from "@/lib/api/types";
import { setup } from "../hooks-harness";

describe("regression: rollback-keeps-realtime-items", () => {
  it("undoes only the label that failed to rename", async () => {
    const { qc, wrapper, api } = setup(300);
    const labels = renderHook(() => useLabels("w_oss"), { wrapper });
    await waitFor(() => expect(labels.result.current.isSuccess).toBe(true));
    const first = labels.result.current.data?.[0] as Label;
    const { result } = renderHook(() => useUpdateLabel("w_oss"), { wrapper });

    api.failNext("updateLabel");
    act(() =>
      result.current.mutate({ id: first.id, patch: { name: "renamed" } }),
    );
    await waitFor(() =>
      expect(qc.getQueryData<Label[]>(keys.labels("w_oss"))?.[0]?.name).toBe(
        "renamed",
      ),
    );
    const theirs: Label = {
      id: "l_theirs",
      workspaceId: "w_oss",
      name: "theirs",
      color: "red",
    };
    applyRealtimeEvent(qc, {
      id: "e_label",
      actorId: "u_luan",
      type: "label.created",
      label: theirs,
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    const list = qc.getQueryData<Label[]>(keys.labels("w_oss")) ?? [];
    expect(list.find((l) => l.id === first.id)?.name).toBe(first.name);
    expect(list).toContainEqual(theirs);
  });
});
