// Bug: a failed create in the new task dialog threw the draft away.
// Symptom: the dialog cleared the title, description and images and closed
// before the server answered; when the create failed, only a toast was left.
// The dialog became the column composer (ADR 0025), which empties at once so
// the next task can be typed; a failed create must bring the words back.
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDraftCreate } from "@/components/board/use-draft-create";
import { blankDraft } from "@/lib/board/formation";

const failing = () => Promise.reject(new Error("offline"));
// lets the rejected create's handlers run before asserting
const settle = () => new Promise((done) => setTimeout(done, 0));

describe("regression: new-task-failed-create-keeps-draft", () => {
  it("brings the draft back when the create fails", async () => {
    const { result } = renderHook(() => useDraftCreate(failing, [], []));
    const draft = {
      ...blankDraft,
      title: "Fix login",
      priority: "high" as const,
    };
    act(() => result.current.setDraft(draft));
    await act(async () => {
      result.current.submit("todo");
      await settle();
    });
    expect(result.current.draft).toEqual(draft);
  });

  it("does not overwrite a draft started while the first one saved", async () => {
    let reject = () => {};
    const slow = () =>
      new Promise<never>((_, no) => {
        reject = () => no(new Error("offline"));
      });
    const { result } = renderHook(() => useDraftCreate(slow, [], []));
    act(() => result.current.setDraft({ ...blankDraft, title: "First" }));
    act(() => result.current.submit("todo"));
    expect(result.current.draft).toEqual(blankDraft);

    act(() => result.current.setDraft({ ...blankDraft, title: "Second" }));
    await act(async () => {
      reject();
      await settle();
    });
    expect(result.current.draft.title).toBe("Second");
  });
});
