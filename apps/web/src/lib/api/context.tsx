"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { BroadcastRealtime } from "@/lib/realtime/broadcast";
import { MemoryRealtime } from "@/lib/realtime/memory";
import type { Realtime } from "@/lib/realtime/types";
import type { ApiClient, DemoControls } from "./client";
import { LocalStoragePersistence, MemoryPersistence, MockApi } from "./mock";

export type Services = {
  api: ApiClient;
  /** Present on the mock only */
  demo?: DemoControls;
  realtime: Realtime;
};

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("ServicesProvider is missing");
  return services;
}

/** Reads a number from localStorage; used for the e2e/dev latency override. */
function readNumber(key: string): number | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null && raw !== "" && Number.isFinite(Number(raw))) {
      return Number(raw);
    }
  } catch {
    // storage unavailable
  }
  return undefined;
}

/** The demo wiring: mock API on localStorage, realtime over BroadcastChannel. */
export function createDemoServices(): Services {
  const browser = typeof window !== "undefined";
  // BroadcastChannel would keep the server process open, so SSR gets memory
  const realtime = browser ? new BroadcastRealtime() : new MemoryRealtime();
  const api = new MockApi({
    persistence: browser
      ? new LocalStoragePersistence()
      : new MemoryPersistence(),
    realtime,
    latencyMs: browser ? readNumber("oss.latency") : undefined,
  });
  return { api, demo: api, realtime };
}

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Realtime events and mutations keep the cache current; no refetching.
        staleTime: Number.POSITIVE_INFINITY,
        refetchOnWindowFocus: false,
        retry: false,
      },
    },
  });
}

export function ApiProviders({
  children,
  services,
  queryClient,
}: {
  children: ReactNode;
  services?: Services;
  queryClient?: QueryClient;
}) {
  const [value] = useState(() => services ?? createDemoServices());
  const [client] = useState(() => queryClient ?? makeQueryClient());
  return (
    <ServicesContext.Provider value={value}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ServicesContext.Provider>
  );
}
