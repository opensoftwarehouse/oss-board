import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Label, Member } from "@/lib/api/types";
import { blankDraft, type Draft } from "@/lib/board/formation";
import { TaskComposer } from "./task-composer";

// jsdom has no canvas
vi.mock("./composer-dither", () => ({ ComposerDither: () => null }));
// nor scrolling
Element.prototype.scrollIntoView = vi.fn();

const labels: Label[] = [
  { id: "l_bug", workspaceId: "w", name: "Bug", color: "red" },
  { id: "l_design", workspaceId: "w", name: "Design", color: "pink" },
];
const member = (userId: string, name: string): Member => ({
  id: `m_${userId}`,
  workspaceId: "w",
  userId,
  role: "member",
  joinedAt: "2026-12-01T12:00:00Z",
  user: { id: userId, name, handle: userId, avatarUrl: null },
});
const members = [
  member("u_luan", "Luan"),
  member("u_marina", "Marina Costa"),
  member("u_mateus", "Mateus Lima"),
];

// the composer is controlled; this keeps its draft like the board does
function Harness({
  labels,
  spy,
  onCreate,
  onClose,
}: {
  labels: Label[];
  spy: (draft: Draft) => void;
  onCreate: (open: boolean) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(blankDraft);
  spy(draft);
  return (
    <TaskComposer
      identifier="OSS-13"
      labels={labels}
      members={members}
      draft={draft}
      onDraft={setDraft}
      onCreate={onCreate}
      onClose={onClose}
    />
  );
}

function setup(withLabels = labels) {
  const onCreate = vi.fn();
  const onClose = vi.fn();
  let latest: Draft = blankDraft;
  const harness = (list: Label[]) => (
    <Harness
      labels={list}
      spy={(draft) => {
        latest = draft;
      }}
      onCreate={onCreate}
      onClose={onClose}
    />
  );
  const { rerender } = render(harness(withLabels));
  return {
    onCreate,
    onClose,
    draft: () => latest,
    user: userEvent.setup(),
    relabel: (list: Label[]) => rerender(harness(list)),
  };
}

const slot = (name: RegExp) => screen.getByRole("combobox", { name });

describe("TaskComposer", () => {
  it("opens on the title and creates with Enter, or Shift+Enter to open it", async () => {
    const { user, onCreate } = setup();
    const title = screen.getByRole("textbox", { name: "Task title" });
    expect(document.activeElement).toBe(title);
    await user.keyboard("{Enter}");
    expect(onCreate).not.toHaveBeenCalled();

    await user.type(title, "Agent cursor drifts");
    await user.keyboard("{Enter}");
    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(onCreate.mock.calls).toEqual([[false], [true]]);
  });

  it("walks title, priority, assignee and labels with Tab, in a loop", async () => {
    const { user } = setup();
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(slot(/^Priority/));
    expect(screen.getByRole("listbox", { name: "Priority" })).toBeTruthy();
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(slot(/^Assignee/));
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(slot(/^Labels/));
    await user.keyboard("{Tab}");
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Task title" }),
    );
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(document.activeElement).toBe(slot(/^Labels/));
  });

  it("fills each slot from the keyboard", async () => {
    const { user, draft } = setup();
    await user.type(
      screen.getByRole("textbox", { name: "Task title" }),
      "Fix login",
    );
    await user.keyboard("{Tab}2");
    expect(draft().priority).toBe("high");
    expect(slot(/^Priority: High/)).toBeTruthy();

    await user.keyboard("{Tab}m");
    expect(draft().assigneeId).toBe("u_marina");
    // the same letter again moves on to the next name with it
    await user.keyboard("m");
    expect(draft().assigneeId).toBe("u_mateus");
    await user.keyboard("{ArrowDown}");
    expect(draft().assigneeId).toBeNull();

    await user.keyboard("{Tab}[Space]{ArrowDown}[Space]");
    expect(draft().labelIds).toEqual(["l_bug", "l_design"]);
    await user.keyboard("[Space]");
    expect(draft().labelIds).toEqual(["l_bug"]);
    expect(draft().title).toBe("Fix login");
  });

  it("goes back to the title after Enter from a slot", async () => {
    const { user, onCreate } = setup();
    const title = screen.getByRole("textbox", { name: "Task title" });
    await user.type(title, "Fix login");
    await user.keyboard("{Tab}{Tab}{Enter}");
    expect(onCreate).toHaveBeenCalledWith(false);
    expect(document.activeElement).toBe(title);
  });

  it("picks with the mouse and keeps focus on the slot", async () => {
    const { user, draft } = setup();
    await user.click(slot(/^Assignee/));
    await user.click(screen.getByRole("option", { name: /Luan/ }));
    expect(draft().assigneeId).toBe("u_luan");
    expect(document.activeElement).toBe(slot(/^Assignee: Luan/));
  });

  it("leaves Ctrl, Cmd and Alt combos to the browser", async () => {
    const { user, draft } = setup();
    await user.keyboard("{Tab}{Tab}");
    await user.keyboard("{Control>}m{/Control}{Alt>}{ArrowDown}{/Alt}");
    expect(draft().assigneeId).toBeNull();
  });

  it("points the slot at the option its keys act on", async () => {
    const { user } = setup();
    await user.keyboard("{Tab}3");
    const medium = screen.getByRole("option", { name: /Medium/ });
    expect(slot(/^Priority/).getAttribute("aria-activedescendant")).toBe(
      medium.id,
    );
    expect(medium.getAttribute("aria-selected")).toBe("true");
  });

  it("says there are no labels instead of an empty list", async () => {
    const { user } = setup([]);
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByText("No labels")).toBeTruthy();
    // Space with nothing to toggle does nothing, and does not throw
    await user.keyboard("[Space]");
  });

  it("keeps working when the label under the picker is deleted", async () => {
    const { user, draft, relabel } = setup();
    await user.keyboard("{Shift>}{Tab}{/Shift}{ArrowDown}");
    relabel(labels.slice(0, 1));
    await user.keyboard("[Space]");
    expect(draft().labelIds).toEqual(["l_bug"]);
  });

  it("closes on Escape or a press outside", async () => {
    const { user, onClose } = setup();
    await user.keyboard("{Tab}{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(document.body);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("shows the predicted id and a title one line long", async () => {
    const { user, draft } = setup();
    expect(screen.getByText("OSS-13")).toBeTruthy();
    const title = screen.getByRole("textbox", { name: "Task title" });
    await user.click(title);
    await user.paste("two\nlines");
    expect(draft().title).toBe("two lines");
  });
});
