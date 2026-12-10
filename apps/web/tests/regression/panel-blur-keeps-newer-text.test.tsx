// Bug: focusing the title or description and leaving without typing saved the
// old text over a newer one that a teammate or agent wrote meanwhile.
// Symptom: the draft stops following the server while the field has focus,
// and on blur it was compared with the new server value, so the stale,
// untouched draft looked like a change and was written back.
// Found in an audit on 2026-12-10.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskPanel } from "@/components/board/task-panel";
import type { Task } from "@/lib/api/types";
import { setup } from "../hooks-harness";

vi.mock("@/components/scene/landscape", () => ({ Landscape: () => null }));

async function open() {
  const { api, wrapper: Wrapper } = setup(0);
  const { description: _, ...task } = await api.getTask("t_oss_2");
  const onUpdate = vi.fn();
  const panel = (t: Task) => (
    <Wrapper>
      <TaskPanel
        task={t}
        labels={[]}
        members={[]}
        canEdit
        instant={false}
        exiting={false}
        onUpdate={onUpdate}
        onDelete={() => {}}
        onClose={() => {}}
      />
    </Wrapper>
  );
  const view = render(panel(task as Task));
  return {
    task: task as Task,
    onUpdate,
    rerender: (t: Task) => view.rerender(panel(t)),
  };
}

describe("regression: panel-blur-keeps-newer-text", () => {
  it("does not save an untouched title over a teammate's newer one", async () => {
    const { task, onUpdate, rerender } = await open();
    const title = screen.getByRole("textbox", { name: "Title" });
    fireEvent.focus(title);
    rerender({ ...task, title: "Renamed by a teammate" });
    fireEvent.blur(title);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(title).toHaveProperty("value", "Renamed by a teammate");
  });

  it("still saves a title the person changed", async () => {
    const { task, onUpdate, rerender } = await open();
    const title = screen.getByRole("textbox", { name: "Title" });
    fireEvent.focus(title);
    fireEvent.change(title, { target: { value: "Mine" } });
    rerender({ ...task, title: "Renamed by a teammate" });
    fireEvent.blur(title);
    expect(onUpdate).toHaveBeenCalledWith({ title: "Mine" });
  });

  it("does not save an untouched description over a newer one", async () => {
    const { onUpdate } = await open();
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Write" }));
    const field = screen.getByRole("textbox", { name: "Description" });
    fireEvent.focus(field);
    fireEvent.blur(field);
    expect(onUpdate).not.toHaveBeenCalled();
  });
});
