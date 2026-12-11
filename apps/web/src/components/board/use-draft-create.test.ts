import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CreateTaskInput, Task } from "@/lib/api/types";
import { blankDraft } from "@/lib/board/formation";
import { useDraftCreate } from "./use-draft-create";

// lets a settled create's handlers run before asserting
const settle = () => new Promise((done) => setTimeout(done, 0));

describe("useDraftCreate", () => {
  it("keeps every failed draft when two creates fail in a row", async () => {
    const rejects: (() => void)[] = [];
    const create = vi.fn(
      () =>
        new Promise<Task>((_, no) => {
          rejects.push(() => no(new Error("offline")));
        }),
    );
    const { result } = renderHook(() => useDraftCreate(create, [], []));
    act(() => result.current.setDraft({ ...blankDraft, title: "A" }));
    act(() => result.current.submit("todo"));
    act(() => result.current.setDraft({ ...blankDraft, title: "B" }));
    act(() => result.current.submit("todo"));

    // A fails into the empty composer, B fails while A is back in it
    await act(async () => {
      rejects[0]();
      rejects[1]();
      await settle();
    });
    expect(result.current.draft.title).toBe("A");

    // creating A again brings B back next
    act(() => result.current.submit("todo"));
    expect(result.current.draft.title).toBe("B");
  });

  it("creates without labels or people removed mid-draft", () => {
    const create = vi.fn((_: CreateTaskInput) => new Promise<Task>(() => {}));
    const { result, rerender } = renderHook(
      ({ labels }) => useDraftCreate(create, labels, [{ userId: "u_luan" }]),
      { initialProps: { labels: [{ id: "l_bug" }, { id: "l_design" }] } },
    );
    act(() =>
      result.current.setDraft({
        ...blankDraft,
        title: "Fix login",
        assigneeId: "u_luan",
        labelIds: ["l_bug", "l_design"],
      }),
    );
    rerender({ labels: [{ id: "l_bug" }] });
    expect(result.current.draft.labelIds).toEqual(["l_bug"]);

    act(() => result.current.submit("todo"));
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ labelIds: ["l_bug"], assigneeId: "u_luan" }),
    );
  });
});
