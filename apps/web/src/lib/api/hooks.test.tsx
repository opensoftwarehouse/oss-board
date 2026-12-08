import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import { applyRealtimeEvent, keys } from "./cache";
import { ApiProviders, type Services } from "./context";
import {
  useCreateTask,
  useDeleteTask,
  useMoveTask,
  useTask,
  useTasks,
  useUpdateTask,
} from "./hooks";
import { MemoryPersistence, MockApi } from "./mock";
import type { Project, Task } from "./types";

const project: Project = {
  id: "p_oss",
  workspaceId: "w_oss",
  key: "OSS",
  slug: "oss",
  name: "OSS",
};

function setup(latencyMs = 250) {
  const api = new MockApi({ latencyMs, persistence: new MemoryPersistence() });
  const services: Services = {
    api,
    demo: api,
    realtime: new MemoryRealtime(new MemoryBus()),
  };
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiProviders services={services} queryClient={qc}>
      {children}
    </ApiProviders>
  );
  return { api, qc, wrapper };
}

type Wrapper = ReturnType<typeof setup>["wrapper"];

const cached = (qc: QueryClient) =>
  qc.getQueryData<Task[]>(keys.tasks("p_oss")) ?? [];
const find = (qc: QueryClient, id: string) =>
  cached(qc).find((t) => t.id === id);

async function loaded(wrapper: Wrapper) {
  const q = renderHook(() => useTasks("p_oss"), { wrapper });
  await waitFor(() => expect(q.result.current.isSuccess).toBe(true));
  return q;
}

describe("optimistic mutations", () => {
  it("move updates the cache synchronously and keeps it once the server agrees", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const { result } = renderHook(() => useMoveTask("p_oss"), { wrapper });

    act(() =>
      result.current.mutate({ id: "t_oss_9", status: "done", rank: "a9" }),
    );
    expect(find(qc, "t_oss_9")).toMatchObject({ status: "done", rank: "a9" });

    await waitFor(async () => {
      expect(await api.getTask("t_oss_9")).toMatchObject({
        status: "done",
        rank: "a9",
      });
    });
    expect(find(qc, "t_oss_9")).toMatchObject({ status: "done", rank: "a9" });
  });

  it("move rolls back only that task when the server fails", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const original = find(qc, "t_oss_9");
    const other = find(qc, "t_oss_10");
    const { result } = renderHook(() => useMoveTask("p_oss"), { wrapper });

    api.failNext("moveTask");
    act(() =>
      result.current.mutate({ id: "t_oss_9", status: "done", rank: "a9" }),
    );
    expect(find(qc, "t_oss_9")?.status).toBe("done");

    await waitFor(() => expect(find(qc, "t_oss_9")).toEqual(original));
    expect(find(qc, "t_oss_10")).toEqual(other);
  });

  it("update shows the new value at once and rolls back on error", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const original = find(qc, "t_oss_2");
    const { result } = renderHook(() => useUpdateTask("p_oss"), { wrapper });

    api.failNext("updateTask");
    act(() =>
      result.current.mutate({ id: "t_oss_2", patch: { title: "Renamed" } }),
    );
    await waitFor(() => expect(find(qc, "t_oss_2")?.title).toBe("Renamed"));
    await waitFor(() => expect(find(qc, "t_oss_2")).toEqual(original));
  });

  it("records the server version of its own write, so a late older event is ignored", async () => {
    const { qc, wrapper, api } = setup(0);
    await loaded(wrapper);
    const { result } = renderHook(() => useUpdateTask("p_oss"), { wrapper });
    const before = find(qc, "t_oss_2") as Task;

    // Another client wrote version 2; our write becomes version 3.
    const theirs = await api.updateTask("t_oss_2", { title: "Theirs" });
    act(() =>
      result.current.mutate({ id: "t_oss_2", patch: { title: "Mine" } }),
    );
    await waitFor(() => expect(find(qc, "t_oss_2")?.version).toBe(3));

    // Their event arrives only now, after ours was saved.
    applyRealtimeEvent(qc, {
      id: "e_late",
      actorId: "u_luan",
      type: "task.updated",
      version: theirs.version,
      taskId: "t_oss_2",
      projectId: "p_oss",
      changes: { title: "Theirs" },
    });
    expect(find(qc, "t_oss_2")).toMatchObject({ title: "Mine", version: 3 });
    expect(before.version).toBe(1);
  });

  it("create shows a temporary card, then swaps it for the real task", async () => {
    const { qc, wrapper } = setup();
    await loaded(wrapper);
    const { result } = renderHook(() => useCreateTask(project), { wrapper });

    act(() => result.current.mutate({ title: "Optimistic", status: "todo" }));
    await waitFor(() =>
      expect(cached(qc).some((t) => t.id.startsWith("tmp_"))).toBe(true),
    );
    expect(cached(qc).find((t) => t.title === "Optimistic")?.identifier).toBe(
      "OSS-13",
    );

    await waitFor(() =>
      expect(cached(qc).some((t) => t.id.startsWith("tmp_"))).toBe(false),
    );
    const real = cached(qc).filter((t) => t.title === "Optimistic");
    expect(real).toHaveLength(1);
    expect(real[0].id).toMatch(/^t_/);
  });

  it("create removes the temporary card when the server fails", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const count = cached(qc).length;
    const { result } = renderHook(() => useCreateTask(project), { wrapper });

    api.failNext("createTask");
    act(() => result.current.mutate({ title: "Doomed" }));
    await waitFor(() => expect(cached(qc)).toHaveLength(count + 1));
    await waitFor(() => expect(cached(qc)).toHaveLength(count));
  });

  it("delete removes the card at once and restores it on error", async () => {
    const { qc, wrapper, api } = setup();
    await loaded(wrapper);
    const original = find(qc, "t_oss_9") as Task;
    const { result } = renderHook(() => useDeleteTask("p_oss"), { wrapper });

    api.failNext("deleteTask");
    act(() => result.current.mutate(original));
    await waitFor(() => expect(find(qc, "t_oss_9")).toBeUndefined());
    await waitFor(() => expect(find(qc, "t_oss_9")).toEqual(original));
  });
});

describe("task detail", () => {
  it("still loads when an edit lands before the description does", async () => {
    const { qc, wrapper } = setup();
    await loaded(wrapper);
    const detail = renderHook(() => useTask("t_oss_2"), { wrapper });
    const { result } = renderHook(() => useUpdateTask("p_oss"), { wrapper });
    act(() =>
      result.current.mutate({ id: "t_oss_2", patch: { priority: "low" } }),
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true));
    expect(find(qc, "t_oss_2")?.priority).toBe("low");
  });

  it("refetches when the panel opens again, so missed changes show", async () => {
    const { wrapper, api } = setup(0);
    const first = renderHook(() => useTask("t_oss_2"), { wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    // changed while nobody listened, so no event patched the cache
    await api.updateTask("t_oss_2", { description: "changed elsewhere" });
    const again = renderHook(() => useTask("t_oss_2"), { wrapper });
    await waitFor(() =>
      expect(again.result.current.data?.description).toBe("changed elsewhere"),
    );
  });

  it("move updates the detail too, not only its version", async () => {
    const { qc, wrapper } = setup(0);
    await loaded(wrapper);
    const detail = renderHook(() => useTask("t_oss_9"), { wrapper });
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true));
    const { result } = renderHook(() => useMoveTask("p_oss"), { wrapper });
    act(() =>
      result.current.mutate({ id: "t_oss_9", status: "done", rank: "a9" }),
    );
    await waitFor(() => expect(find(qc, "t_oss_9")?.version).toBe(2));
    expect(qc.getQueryData(keys.task("t_oss_9"))).toMatchObject({
      status: "done",
      rank: "a9",
      version: 2,
    });
  });
});
