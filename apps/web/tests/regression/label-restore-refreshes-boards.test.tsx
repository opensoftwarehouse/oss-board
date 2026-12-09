// Bug: undoing a label delete brought the label back, but not on the cards.
// Symptom: a board fetched while the label was gone came without it (the API
// hides deleted labels), and nothing fetched the board again after Undo.
// Fixed in: fix(web) commit "refresh boards and label usage after deleting or restoring a label".
// The second case is the same gap in another tab, which learns of the Undo
// only through the realtime event.
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { applyRealtimeEvent, keys } from "@/lib/api/cache";
import { useDeleteLabel, useRestoreLabel } from "@/lib/api/hooks";
import type { Label } from "@/lib/api/types";
import { cached, loaded, setup } from "../hooks-harness";

describe("regression: label-restore-refreshes-boards", () => {
  it("puts the label back on its cards after Undo", async () => {
    const { qc, wrapper, api } = setup(0);
    await loaded(wrapper);
    const card = cached(qc).find((t) => t.labelIds.length > 0);
    if (!card) throw new Error("the seed has labelled tasks");
    const [labelId] = card.labelIds;
    const bug = (await api.listLabels("w_oss")).find(
      (l) => l.id === labelId,
    ) as Label;

    const del = renderHook(() => useDeleteLabel("w_oss"), { wrapper });
    await act(() => del.result.current.mutateAsync(bug));
    await waitFor(() =>
      expect(cached(qc).find((t) => t.id === card.id)?.labelIds).not.toContain(
        labelId,
      ),
    );

    const restore = renderHook(() => useRestoreLabel("w_oss"), { wrapper });
    await act(() => restore.result.current.mutateAsync(bug));
    await waitFor(() =>
      expect(cached(qc).find((t) => t.id === card.id)?.labelIds).toContain(
        labelId,
      ),
    );
  });

  it("refreshes boards and counts in another tab when a label is restored", () => {
    const qc = new QueryClient();
    const refetch = vi.spyOn(qc, "invalidateQueries");
    const label: Label = {
      id: "l_bug",
      workspaceId: "w_oss",
      name: "Bug",
      color: "red",
    };
    applyRealtimeEvent(qc, {
      id: "e_1",
      actorId: "u_luan",
      type: "label.created",
      label,
      restored: true,
    });
    expect(refetch).toHaveBeenCalledWith({ queryKey: ["tasks"] });
    expect(refetch).toHaveBeenCalledWith({
      queryKey: keys.labelUsage("w_oss"),
    });
  });
});
