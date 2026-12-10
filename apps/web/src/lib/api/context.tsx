"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import type { PresenceTransport } from "@/lib/realtime/presence";
import type { Realtime } from "@/lib/realtime/types";
import type { ApiClient, DemoControls } from "./client";
import { createApiServices } from "./services-api";
import { createDemoServices } from "./services-demo";

export type Services = {
  api: ApiClient;
  /** Present on the mock only */
  demo?: DemoControls;
  realtime: Realtime;
  /** Other people's pointers (ADR 0023); the real backend only */
  presence?: PresenceTransport;
};

const ServicesContext = createContext<Services | null>(null);

export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("ServicesProvider is missing");
  return services;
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
      // the env var itself, not DATA_SOURCE: Next inlines it here, so the
      // build folds this to one branch and drops the other source's code
      // (the mock and its seed, or the HTTP and WebSocket clients)
      (process.env.NEXT_PUBLIC_DATA_SOURCE === "api"
        ? createApiServices()
        : createDemoServices()),
  );
  const [client] = useState(() => queryClient ?? makeQueryClient());
  return (
    <ServicesContext.Provider value={value}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </ServicesContext.Provider>
  );
}
