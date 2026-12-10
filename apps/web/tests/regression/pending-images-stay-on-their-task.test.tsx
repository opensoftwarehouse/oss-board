// Bug: switching tasks with the panel open carried pending and failed images
// over to the next task, and Retry uploaded them to that task instead.
// Symptom: the panel stays mounted across tasks and its pending list was not
// tied to a task id, so the new task's id was used for the retry.
// Found in an audit on 2026-12-10.
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ClipboardEvent } from "react";
import { describe, expect, it } from "vitest";
import { useTaskImages } from "@/components/board/attachments";
import { setup } from "../hooks-harness";

const png = () =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "a.png", {
    type: "image/png",
  });

const paste = (files: File[]) =>
  ({
    clipboardData: { files, getData: () => "" },
    target: document.body,
    preventDefault() {},
  }) as unknown as ClipboardEvent;

describe("regression: pending-images-stay-on-their-task", () => {
  it("shows and retries a failed image only on the task it was for", async () => {
    const { api, wrapper } = setup(0);
    const upload = api.uploadAttachment.bind(api);
    const targets: string[] = [];
    let fail = true;
    api.uploadAttachment = (taskId, file) => {
      targets.push(taskId);
      return fail ? Promise.reject(new Error("offline")) : upload(taskId, file);
    };
    const { result, rerender } = renderHook(({ id }) => useTaskImages(id, 0), {
      wrapper,
      initialProps: { id: "t_oss_2" },
    });
    act(() => result.current.region.onPaste(paste([png()])));
    await waitFor(() =>
      expect(result.current.pending[0]?.state).toBe("failed"),
    );
    const failed = result.current.pending[0];

    rerender({ id: "t_oss_3" });
    expect(result.current.pending).toHaveLength(0);

    fail = false;
    act(() => result.current.retry(failed));
    await waitFor(() => expect(targets).toHaveLength(2));
    expect(targets[1]).toBe("t_oss_2");
  });
});
