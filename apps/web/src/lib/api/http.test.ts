import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./client";
import { HttpApi } from "./http";

/** An unsigned JWT with the given `exp` (seconds); HttpApi only reads the payload. */
function jwt(exp: number, tag = "a") {
  const b64 = (o: object) =>
    btoa(JSON.stringify(o))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return `${b64({ alg: "EdDSA" })}.${b64({ exp, tag })}.sig`;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function setup(responses: Response[], tokens: string[] = [jwt(10_000)]) {
  let clock = 0;
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) throw new Error("no response queued");
    return next;
  });
  const getToken = vi.fn(async () => tokens.shift() ?? null);
  const onUnauthorized = vi.fn();
  const api = new HttpApi({
    fetch: fetch as unknown as typeof globalThis.fetch,
    getToken,
    onUnauthorized,
    now: () => clock,
  });
  const auth = (call: number) =>
    (fetch.mock.calls[call]?.[1]?.headers as Record<string, string> | undefined)
      ?.Authorization;
  return {
    api,
    fetch,
    getToken,
    onUnauthorized,
    auth,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

describe("HttpApi", () => {
  it("sends the bearer token, JSON body and path", async () => {
    const t = setup([json(200, { id: "t1" })]);
    await t.api.moveTask("t/1", "done", "a0");
    const [url, init] = t.fetch.mock.calls[0] ?? [];
    expect(url).toBe("/api/tasks/t%2F1/move");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe(JSON.stringify({ status: "done", rank: "a0" }));
    expect(t.auth(0)).toMatch(/^Bearer /);
  });

  it("names its tab in X-Client-Id, so the realtime socket skips the echo", async () => {
    const fetch = vi.fn(async () => json(200, { id: "t1" }));
    const api = new HttpApi({
      fetch: fetch as unknown as typeof globalThis.fetch,
      getToken: async () => jwt(10_000),
      onUnauthorized: vi.fn(),
      clientId: "tab-1",
    });
    await api.moveTask("t1", "done", "a0");
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["X-Client-Id"]).toBe(
      "tab-1",
    );
  });

  it("caches the token until a minute before exp", async () => {
    // exp at 600 s; refresh window opens at 540 s
    const t = setup(
      [json(200, []), json(200, []), json(200, [])],
      [jwt(600, "first"), jwt(1200, "second")],
    );
    await t.api.listWorkspaces();
    t.tick(539_000);
    await t.api.listWorkspaces();
    expect(t.getToken).toHaveBeenCalledTimes(1);
    t.tick(2_000);
    await t.api.listWorkspaces();
    expect(t.getToken).toHaveBeenCalledTimes(2);
    expect(t.auth(2)).toBe(`Bearer ${jwt(1200, "second")}`);
  });

  it("asks for one token when requests start together", async () => {
    const t = setup([json(200, []), json(200, [])]);
    await Promise.all([t.api.listWorkspaces(), t.api.listAccessTokens()]);
    expect(t.getToken).toHaveBeenCalledTimes(1);
  });

  it("drops the token and retries once on 401", async () => {
    const t = setup(
      [json(401, { code: "unauthorized" }), json(200, { id: "u1" })],
      [jwt(10_000, "old"), jwt(10_000, "new")],
    );
    await expect(t.api.getMe()).resolves.toEqual({ id: "u1" });
    expect(t.auth(1)).toBe(`Bearer ${jwt(10_000, "new")}`);
    expect(t.onUnauthorized).not.toHaveBeenCalled();
  });

  it("signals sign-out when the retry also gets 401", async () => {
    const body = {
      status: 401,
      code: "unauthorized",
      message: "Sign in first",
    };
    const t = setup([json(401, body), json(401, body)], [jwt(1), jwt(2)]);
    await expect(t.api.getMe()).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
    });
    expect(t.fetch).toHaveBeenCalledTimes(2);
    expect(t.onUnauthorized).toHaveBeenCalledOnce();
  });

  it("parses the API's error body", async () => {
    const t = setup([
      json(409, { status: 409, code: "taken", message: "Slug is taken" }),
    ]);
    const err = await t.api
      .createWorkspace({ name: "A", slug: "a" })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 409,
      code: "taken",
      message: "Slug is taken",
    });
  });

  it("keeps plain-text rejections readable", async () => {
    const t = setup([
      new Response("Failed to parse the request body", { status: 400 }),
    ]);
    await expect(t.api.listWorkspaces()).rejects.toMatchObject({
      status: 400,
      code: "http",
      message: "Failed to parse the request body",
    });
  });

  it("resolves 204 routes with undefined", async () => {
    const t = setup([new Response(null, { status: 204 })]);
    await expect(t.api.deleteTask("t1")).resolves.toBeUndefined();
  });
  it("signals sign-out without calling the server when there is no session", async () => {
    const t = setup([], []);
    await expect(t.api.getMe()).rejects.toMatchObject({
      status: 401,
      code: "unauthorized",
    });
    expect(t.fetch).not.toHaveBeenCalled();
    expect(t.onUnauthorized).toHaveBeenCalledOnce();
  });

  it("keeps a token a concurrent request already renewed", async () => {
    // B's 401 for the old token lands after A has fetched a new one; B must
    // retry with that token instead of throwing it away and asking again.
    const tokens = [jwt(10_000, "old"), jwt(10_000, "new")];
    const getToken = vi.fn(async () => tokens.shift() ?? null);
    let releaseB: (r: Response) => void = () => {};
    const queue: Array<Response | Promise<Response>> = [
      json(401, {}), // A, old token
      new Promise<Response>((r) => {
        releaseB = r;
      }), // B, old token, held back
      json(200, { id: "a" }), // A retry, new token
      json(200, { id: "b" }), // B retry
    ];
    const fetch = vi.fn(async () => {
      const next = queue.shift();
      if (!next) throw new Error("no response queued");
      return next;
    });
    const api = new HttpApi({
      fetch: fetch as unknown as typeof globalThis.fetch,
      getToken,
      onUnauthorized: vi.fn(),
      now: () => 0,
    });
    const a = api.getMe();
    const b = api.getMe();
    await expect(a).resolves.toEqual({ id: "a" });
    releaseB(json(401, {}));
    await expect(b).resolves.toEqual({ id: "b" });
    expect(getToken).toHaveBeenCalledTimes(2);
  });

  it("turns a 2xx body that is not JSON into an ApiError", async () => {
    const t = setup([new Response("<html>", { status: 200 })]);
    await expect(t.api.getMe()).rejects.toMatchObject({
      status: 200,
      code: "http",
    });
  });
});
