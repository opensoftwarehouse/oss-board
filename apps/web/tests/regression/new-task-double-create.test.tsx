// Bug: Cmd/Ctrl+Enter in the title of the new task dialog created the task twice.
// Symptom: the title's own Enter handler created it, then the key event bubbled
// to the dialog's Cmd+Enter handler, which created it again from the same draft.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewTaskDialog } from "@/components/board/new-task-dialog";
import type { Project } from "@/lib/api/types";
import { setup } from "../hooks-harness";

// The cover renders in a Web Worker, which jsdom does not have
vi.mock("@/components/scene/landscape", () => ({ Landscape: () => null }));

const project: Project = {
  id: "p_oss",
  workspaceId: "w_oss",
  key: "OSS",
  slug: "oss",
  name: "OSS",
};

describe("regression: new-task-double-create", () => {
  it("creates once on Cmd+Enter in the title", async () => {
    const { wrapper: Wrapper } = setup(0);
    const onCreate = vi.fn(async () => true);
    render(
      <Wrapper>
        <NewTaskDialog
          project={project}
          labels={[]}
          members={[]}
          status="todo"
          onStatus={() => {}}
          onClose={() => {}}
          onCreate={onCreate}
        />
      </Wrapper>,
    );
    const title = await screen.findByRole("textbox", { name: "Title" });
    fireEvent.change(title, { target: { value: "Fix login" } });
    fireEvent.keyDown(title, { key: "Enter", metaKey: true });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
