"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { DATA_SOURCE } from "@/lib/data-source";
import { BroadcastRealtime } from "@/lib/realtime/broadcast";
import { MemoryRealtime } from "@/lib/realtime/memory";
import type { Realtime } from "@/lib/realtime/types";
import { loginPathFor } from "@/lib/return-path";
import type { ApiClient, DemoControls } from "./client";
import { HttpApi } from "./http";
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

/**
 * The real backend: REST to the Rust API with a Better Auth JWT. Realtime is a
 * no-op until the WebSocket lands (phase 4): a lone MemoryRealtime has no
 * peers, so nothing is published or received.
 */
export function createApiServices(): Services {
  const api = new HttpApi({
    getToken: async () => {
      const { data } = await authClient.token();
      return data?.token ?? null;
    },
    onUnauthorized: () => {
      const { pathname, search } = window.location;
      // a full load, not router.push: it drops every cached query of the old session
      if (pathname !== "/login") {
        window.location.assign(loginPathFor(`${pathname}${search}`));
      }
    },
  });
  return { api, realtime: new MemoryRealtime() };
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
  const [value] = useState(
    () =>
      services ??
      (DATA_SOURCE === "api" ? createApiServices() : createDemoServices()),
  );
  const [client] = useState(() => queryClient ?? makeQueryClient());
  return (
    <ServicesContext.Provider value={value}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ServicesContext.Provider>
  );
}
