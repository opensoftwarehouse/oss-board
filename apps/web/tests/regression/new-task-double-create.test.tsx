// Bug: Cmd/Ctrl+Enter in the title of the new task dialog created the task twice.
// Symptom: the title's own Enter handler created it, then the key event bubbled
// to the dialog's Cmd+Enter handler, which created it again from the same draft.
// The dialog became the column composer (ADR 0025); its title and its slot
// buttons share one key handler, which must still create once.
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TaskComposer } from "@/components/board/task-composer";
import { blankDraft } from "@/lib/board/formation";

// jsdom has no canvas
vi.mock("@/components/board/composer-dither", () => ({
  ComposerDither: () => null,
}));
// nor scrolling
Element.prototype.scrollIntoView = vi.fn();

function Harness({ onCreate }: { onCreate: (open: boolean) => void }) {
  const [draft, setDraft] = useState(blankDraft);
  return (
    <TaskComposer
      identifier="OSS-13"
      labels={[]}
      members={[]}
      draft={draft}
      onDraft={setDraft}
      onCreate={onCreate}
      onClose={() => {}}
    />
  );
}

describe("regression: new-task-double-create", () => {
  it("creates once on Cmd+Enter in the title", () => {
    const onCreate = vi.fn();
    render(<Harness onCreate={onCreate} />);
    const title = screen.getByRole("textbox", { name: "Task title" });
    fireEvent.change(title, { target: { value: "Fix login" } });
    fireEvent.keyDown(title, { key: "Enter", metaKey: true });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("creates once on Enter from a slot button", () => {
    const onCreate = vi.fn();
    render(<Harness onCreate={onCreate} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Task title" }), {
      target: { value: "Fix login" },
    });
    fireEvent.keyDown(screen.getByRole("combobox", { name: /^Priority/ }), {
      key: "Enter",
    });
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
