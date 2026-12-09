// Bug: a failed create in the new task dialog threw the draft away.
// Symptom: the dialog cleared the title, description and images and closed
// before the server answered; when the create failed, only a toast was left.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NewTaskDialog } from "@/components/board/new-task-dialog";
import type { Project } from "@/lib/api/types";
import { setup } from "../hooks-harness";

vi.mock("@/components/scene/landscape", () => ({ Landscape: () => null }));

const project: Project = {
  id: "p_oss",
  workspaceId: "w_oss",
  key: "OSS",
  slug: "oss",
  name: "OSS",
};

describe("regression: new-task-failed-create-keeps-draft", () => {
  it("keeps the dialog open with the draft when the create fails", async () => {
    const { wrapper: Wrapper } = setup(0);
    const onClose = vi.fn();
    render(
      <Wrapper>
        <NewTaskDialog
          project={project}
          labels={[]}
          members={[]}
          status="todo"
          onStatus={() => {}}
          onClose={onClose}
          onCreate={async () => false}
        />
      </Wrapper>,
    );
    const title = await screen.findByRole("textbox", { name: "Title" });
    fireEvent.change(title, { target: { value: "Fix login" } });
    await act(async () => {
      fireEvent.keyDown(title, { key: "Enter" });
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveProperty(
      "value",
      "Fix login",
    );
  });
});
