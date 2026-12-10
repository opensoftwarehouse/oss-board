import { authClient } from "@/lib/auth-client";
import { newClientId, WebSocketRealtime } from "@/lib/realtime/websocket";
import { loginPathFor } from "@/lib/return-path";
import type { Services } from "./context";
import { HttpApi } from "./http";

/**
 * The real backend: REST to the Rust API with a Better Auth JWT, and realtime
 * over its WebSocket. Both share one tab id, so the socket skips the echo of
 * this tab's own writes.
 */
export function createApiServices(): Services {
  const clientId = newClientId();
  const api = new HttpApi({
    clientId,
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
  const realtime = new WebSocketRealtime({
    // through Next's /api rewrite, like REST: one origin (ADR 0018)
    url: () =>
      `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.host}/api/ws`,
    getToken: (options) => api.currentToken(options),
    clientId,
  });
  return { api, realtime, presence: realtime };
}
