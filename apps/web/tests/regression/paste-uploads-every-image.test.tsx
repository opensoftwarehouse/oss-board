// Bug: pasting several images on an open task uploaded them, but all but the
// last stayed on screen with a spinner forever.
// Symptom: mutate's own callbacks fire only for the latest call, so earlier
// uploads never left the pending list.
// Fixed in: fix(web) commit "upload images for every task and paste, not only the latest".
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ClipboardEvent } from "react";
import { describe, expect, it } from "vitest";
import { useTaskImages } from "@/components/board/attachments";
import { setup } from "../hooks-harness";

const png = (name: string) =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name, {
    type: "image/png",
  });

describe("regression: paste-uploads-every-image", () => {
  it("clears every pasted image once it has uploaded", async () => {
    const { wrapper } = setup(20);
    const { result } = renderHook(() => useTaskImages("t_oss_2", 0), {
      wrapper,
    });
    const files = [png("a.png"), png("b.png"), png("c.png")];
    act(() =>
      result.current.region.onPaste({
        clipboardData: { files, getData: () => "" },
        target: document.body,
        preventDefault() {},
      } as unknown as ClipboardEvent),
    );
    expect(result.current.pending).toHaveLength(3);
    await waitFor(() => expect(result.current.pending).toHaveLength(0));
  });
});
