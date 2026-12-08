// Shared setup for tests that drive the query hooks against the mock API.
import { QueryClient } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect } from "vitest";
import { keys } from "@/lib/api/cache";
import { ApiProviders, type Services } from "@/lib/api/context";
import { useTasks } from "@/lib/api/hooks";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import type { Task } from "@/lib/api/types";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";

export function setup(latencyMs = 250) {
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

export type Wrapper = ReturnType<typeof setup>["wrapper"];

export const cached = (qc: QueryClient) =>
  qc.getQueryData<Task[]>(keys.tasks("p_oss")) ?? [];
export const find = (qc: QueryClient, id: string) =>
  cached(qc).find((t) => t.id === id);

export async function loaded(wrapper: Wrapper) {
  const q = renderHook(() => useTasks("p_oss"), { wrapper });
  await waitFor(() => expect(q.result.current.isSuccess).toBe(true));
  return q;
}
