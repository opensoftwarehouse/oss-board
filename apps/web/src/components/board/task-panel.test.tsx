import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { keys } from "@/lib/api/cache";
import type { Task } from "@/lib/api/types";
import { setup } from "../../../tests/hooks-harness";
import { TaskPanel } from "./task-panel";

// The cover renders in a Web Worker, which jsdom does not have
vi.mock("@/components/scene/landscape", () => ({ Landscape: () => null }));

async function open(latencyMs: number) {
  const { api, qc, wrapper: Wrapper } = setup(latencyMs);
  const { description: _, ...task } = await api.getTask("t_oss_2");
  const onUpdate = vi.fn();
  render(
    <Wrapper>
      <TaskPanel
        task={task as Task}
        labels={[]}
        members={[]}
        canEdit
        instant={false}
        exiting={false}
        onUpdate={onUpdate}
        onDelete={() => {}}
        onClose={() => {}}
      />
    </Wrapper>,
  );
  return { api, qc, onUpdate };
}

const field = () => screen.queryByRole("textbox", { name: "Description" });

describe("TaskPanel description", () => {
  // Editing an empty field before the text arrives would save a blank over it
  it("offers no description field until the text has loaded", async () => {
    const { onUpdate } = await open(200);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(field()).toBeNull();
    act(() => screen.getByRole("button", { name: "Write" }).click());
    expect(field()).toBeNull();

    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("locks the field while a newer text is being fetched", async () => {
    const { api, qc } = await open(0);
    await waitFor(() => expect(screen.queryByText("Loading…")).toBeNull());
    act(() => screen.getByRole("button", { name: "Write" }).click());
    expect(field()).toHaveProperty("readOnly", false);

    api.setLatency(200);
    act(() => {
      void qc.invalidateQueries({ queryKey: keys.task("t_oss_2") });
    });
    await waitFor(() => expect(field()).toHaveProperty("readOnly", true));
    await waitFor(() => expect(field()).toHaveProperty("readOnly", false));
  });
});
