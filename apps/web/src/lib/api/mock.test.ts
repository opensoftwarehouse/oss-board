import { describe, expect, it, vi } from "vitest";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import { type RealtimeEvent, topics } from "@/lib/realtime/types";
import { ApiError } from "./client";
import {
  LocalStoragePersistence,
  MemoryPersistence,
  MockApi,
  type Persistence,
} from "./mock";
import { createSeed } from "./seed";

/** Fields the mock adds to every event it publishes. */
const meta = { id: expect.any(String), actorId: "u_diorio" };

/** Switches the signed-in user of the stored demo database. */
const actAs = (persistence: Persistence, userId: string) => {
  const db = persistence.read() ?? createSeed();
  persistence.write({ ...db, meId: userId });
};

const make = (options: ConstructorParameters<typeof MockApi>[0] = {}) => {
  const persistence = options.persistence ?? new MemoryPersistence();
  const bus = new MemoryBus();
  const realtime = new MemoryRealtime(bus);
  const peer = new MemoryRealtime(bus);
  const api = new MockApi({ latencyMs: 0, persistence, realtime, ...options });
  const events: RealtimeEvent[] = [];
  const listen = (topic: string) =>
    peer.subscribe(topic, (e) => events.push(e));
  return { api, persistence, peer, events, listen };
};

describe("MockApi seed", () => {
  it("serves a realistic workspace", async () => {
    const { api } = make();
    const [workspaces, me] = await Promise.all([
      api.listWorkspaces(),
      api.getMe(),
    ]);
    expect(workspaces.map((w) => w.slug)).toEqual(["oss-house", "personal"]);
    expect(me.name).toBe("Diório");

    const projects = await api.listProjects("w_oss");
    expect(projects.map((p) => p.key)).toEqual(["OSS", "ECH", "SIT"]);

    let total = 0;
    for (const p of [...projects, ...(await api.listProjects("w_me"))]) {
      total += (await api.listTasks(p.id)).length;
    }
    expect(total).toBeGreaterThanOrEqual(30);

    const members = await api.listMembers("w_oss");
    expect(members.find((m) => m.user.name === "Diório")?.role).toBe("owner");
    expect(members.find((m) => m.user.name === "Luan")?.role).toBe("admin");
  });

  it("lists tasks without descriptions and serves one with it", async () => {
    const { api } = make();
    const [card] = await api.listTasks("p_oss");
    expect(card).not.toHaveProperty("description");
    expect(card).not.toHaveProperty("deletedAt");
    const detail = await api.getTask(card.id);
    expect(detail).toEqual({
      ...card,
      description: expect.any(String),
      attachments: [],
    });
  });

  it("returns tasks in rank order with display ids", async () => {
    const { api } = make();
    const tasks = await api.listTasks("p_oss");
    const ranks = tasks.map((t) => t.rank);
    expect([...ranks].sort()).toEqual(ranks);
    expect(tasks[0].identifier).toMatch(/^OSS-\d+$/);
  });
});

describe("MockApi task mutations", () => {
  it("creates a task at the end of its column and publishes task.created", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    const column = (await api.listTasks("p_oss")).filter(
      (t) => t.status === "todo",
    );
    const task = await api.createTask("p_oss", {
      title: "  New one ",
      status: "todo",
    });

    expect(task.title).toBe("New one");
    expect(task.identifier).toBe("OSS-13");
    expect(task.number).toBe(13);
    expect(task.rank > (column.at(-1)?.rank ?? "")).toBe(true);
    expect(events).toEqual([
      { ...meta, type: "task.created", version: 1, task },
    ]);
  });

  it("rejects an empty title", async () => {
    const { api } = make();
    await expect(
      api.createTask("p_oss", { title: "  " }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("moves one task and leaves every other task untouched", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    const before = await api.listTasks("p_oss");
    const moved = await api.moveTask("t_oss_9", "done", "a5");
    const after = await api.listTasks("p_oss");

    expect(moved).toMatchObject({ status: "done", rank: "a5", version: 2 });
    for (const task of after.filter((t) => t.id !== "t_oss_9")) {
      expect(task).toEqual(before.find((t) => t.id === task.id));
    }
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      ...meta,
      type: "task.updated",
      version: 2,
      taskId: "t_oss_9",
      projectId: "p_oss",
      changes: { status: "done", rank: "a5", updatedAt: expect.any(String) },
    });
  });

  it("announces only the fields an update changed, and ignores unknown ones", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    await api.updateTask("t_oss_2", {
      title: " Short ",
      number: 99,
    } as Parameters<MockApi["updateTask"]>[1]);
    expect(events[0]).toMatchObject({
      changes: { title: "Short", updatedAt: expect.any(String) },
    });
    expect(Object.keys((events[0] as { changes: object }).changes)).toEqual([
      "updatedAt",
      "title",
    ]);
    expect((await api.getTask("t_oss_2")).number).toBe(2);
  });

  it("flags a changed description instead of sending its text", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    await api.updateTask("t_oss_2", { description: "x".repeat(10_000) });
    expect(events[0]).toMatchObject({ descriptionChanged: true });
    expect(JSON.stringify(events[0]).length).toBeLessThan(1000);
  });

  it("updates fields and bumps updatedAt", async () => {
    let now = new Date("2026-11-01T00:00:00Z");
    const { api } = make({ now: () => now });
    const before = await api.getTask("t_oss_2");
    now = new Date("2026-11-02T00:00:00Z");
    const after = await api.updateTask("t_oss_2", {
      priority: "low",
      labelIds: [],
    });
    expect(after.priority).toBe("low");
    expect(after.labelIds).toEqual([]);
    expect(after.updatedAt > before.updatedAt).toBe(true);
    expect(after.createdAt).toBe(before.createdAt);
  });

  it("deletes and restores a task by id, keeping its id, number and rank", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    const original = await api.getTask("t_oss_3");
    await api.deleteTask("t_oss_3");
    await expect(api.getTask("t_oss_3")).rejects.toMatchObject({ status: 404 });
    expect((await api.listTasks("p_oss")).some((t) => t.id === "t_oss_3")).toBe(
      false,
    );

    const restored = await api.restoreTask("t_oss_3");
    const { version, updatedAt, description, attachments, ...kept } = original;
    expect(restored).toMatchObject(kept);
    // delete and restore are both writes, so a late delete event is stale
    expect(restored.version).toBe(version + 2);
    expect(await api.getTask("t_oss_3")).toEqual({
      ...restored,
      description,
      attachments,
    });
    expect(events).toMatchObject([
      { type: "task.deleted", version: version + 1 },
      { type: "task.created", version: version + 2 },
    ]);
  });

  it("404s an unknown id and leaves a live task as it is", async () => {
    const { api } = make();
    await expect(api.restoreTask("t_nope")).rejects.toMatchObject({
      status: 404,
    });
    const {
      description: _,
      attachments: __,
      ...live
    } = await api.getTask("t_oss_3");
    expect(await api.restoreTask("t_oss_3")).toEqual(live);
  });

  it("never reuses a task number after a delete", async () => {
    const { api } = make();
    await api.deleteTask("t_oss_12");
    const next = await api.createTask("p_oss", { title: "after delete" });
    expect(next.number).toBe(13);
  });
});

describe("MockApi persistence and failures", () => {
  it("two instances on one store see each other's writes (two tabs)", async () => {
    const persistence = new MemoryPersistence();
    const a = new MockApi({ latencyMs: 0, persistence });
    const b = new MockApi({ latencyMs: 0, persistence });
    await a.createTask("p_oss", { title: "from a" });
    const seen = await b.listTasks("p_oss");
    expect(seen.some((t) => t.title === "from a")).toBe(true);
    const next = await b.createTask("p_oss", { title: "from b" });
    expect(next.number).toBe(14);
  });

  it("falls back to memory when localStorage throws", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("window", {
      localStorage: {
        getItem: blocked,
        setItem: blocked,
        removeItem: blocked,
      },
    });
    try {
      const api = new MockApi({
        latencyMs: 0,
        persistence: new LocalStoragePersistence("k"),
      });
      await api.createTask("p_oss", { title: "kept in memory" });
      const tasks = await api.listTasks("p_oss");
      expect(tasks.some((t) => t.title === "kept in memory")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("resetDemo restores the seed and announces it", async () => {
    const { api, events, listen } = make();
    listen(topics.demo);
    await api.createTask("p_oss", { title: "temp" });
    await api.resetDemo();
    expect((await api.listTasks("p_oss")).some((t) => t.title === "temp")).toBe(
      false,
    );
    expect(events).toEqual([{ ...meta, type: "demo.reset" }]);
  });

  it("failNext rejects once, then recovers", async () => {
    const { api } = make();
    api.failNext("moveTask");
    await expect(api.moveTask("t_oss_9", "done", "a5")).rejects.toBeInstanceOf(
      ApiError,
    );
    await expect(api.moveTask("t_oss_9", "done", "a5")).resolves.toMatchObject({
      status: "done",
    });
  });

  it("applies the configured latency", async () => {
    vi.useFakeTimers();
    try {
      const api = new MockApi({ latencyMs: 120 });
      let done = false;
      api.getMe().then(() => {
        done = true;
      });
      await vi.advanceTimersByTimeAsync(119);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(2);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("MockApi labels", () => {
  it("creates and recolours a label and publishes both", async () => {
    const { api, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const label = await api.createLabel("w_oss", {
      name: "  Perf ",
      color: "teal",
    });
    expect(label).toMatchObject({ name: "Perf", color: "teal" });
    const recoloured = await api.updateLabel(label.id, { color: "pink" });
    expect(recoloured.color).toBe("pink");
    expect((await api.listLabels("w_oss")).at(-1)).toEqual(recoloured);
    expect(events).toEqual([
      { ...meta, type: "label.created", label },
      { ...meta, type: "label.updated", label: recoloured },
    ]);
  });

  it("rejects an empty name", async () => {
    const { api } = make();
    await expect(
      api.updateLabel("l_bug", { name: "   " }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe("MockApi deleting labels", () => {
  it("hides a deleted label and brings it back on its tasks with Undo", async () => {
    const { api, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const task = (await api.listTasks("p_oss")).find((t) => t.labelIds.length);
    if (!task) throw new Error("the seed has labelled tasks");
    const [labelId] = task.labelIds;

    await api.deleteLabel(labelId);
    expect((await api.listLabels("w_oss")).map((l) => l.id)).not.toContain(
      labelId,
    );
    expect((await api.getTask(task.id)).labelIds).not.toContain(labelId);

    const label = await api.restoreLabel(labelId);
    expect((await api.getTask(task.id)).labelIds).toContain(labelId);
    expect(events).toEqual([
      { ...meta, type: "label.deleted", labelId, workspaceId: "w_oss" },
      { ...meta, type: "label.created", label, restored: true },
    ]);
  });
});

describe("MockApi attachments", () => {
  const png = (size = 4) =>
    new File([new Uint8Array(size)], "print.png", { type: "image/png" });

  it("refuses files the API refuses", async () => {
    const { api } = make();
    await expect(
      api.uploadAttachment("t_oss_2", png(5 * 1024 * 1024 + 1)),
    ).rejects.toMatchObject({ status: 413 });
    await expect(
      api.uploadAttachment(
        "t_oss_2",
        new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }),
      ),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("tells the board when images are added or removed", async () => {
    const { api, events, listen } = make();
    listen(topics.project("p_oss"));
    const image = await api.uploadAttachment("t_oss_2", png());
    await api.deleteAttachment(image.id);
    const changed = {
      ...meta,
      type: "task.attachments",
      taskId: "t_oss_2",
      projectId: "p_oss",
    };
    expect(events).toEqual([changed, changed]);
  });

  it("holds up to 20 images per task, like the API", async () => {
    const { api } = make();
    for (let i = 0; i < 20; i++) await api.uploadAttachment("t_oss_2", png());
    await expect(api.uploadAttachment("t_oss_2", png())).rejects.toMatchObject({
      status: 409,
      code: "too_many",
    });
    expect((await api.getTask("t_oss_2")).attachments).toHaveLength(20);
  });
});

describe("MockApi roles", () => {
  const actAs = (userId: string) => {
    const persistence = new MemoryPersistence();
    const db = createSeed();
    db.meId = userId;
    persistence.write(db);
    return new MockApi({ latencyMs: 0, persistence });
  };

  it("lets a viewer read but not write", async () => {
    const api = actAs("u_caio");
    expect((await api.listTasks("p_oss")).length).toBeGreaterThan(0);
    await expect(
      api.createTask("p_oss", { title: "nope" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(api.moveTask("t_oss_9", "done", "a5")).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      api.updateLabel("l_bug", { color: "blue" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("lets an owner change roles and publishes member.updated", async () => {
    const { api, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const member = await api.updateMemberRole("m_4", "member");
    expect(member.role).toBe("member");
    expect(events).toEqual([{ ...meta, type: "member.updated", member }]);
  });

  it("keeps the last owner in place", async () => {
    const { api } = make();
    await expect(api.updateMemberRole("m_1", "admin")).rejects.toMatchObject({
      status: 409,
      code: "last_owner",
    });
  });

  it("stops an admin from touching an owner or promoting to owner", async () => {
    const api = actAs("u_luan"); // admin
    await expect(api.updateMemberRole("m_1", "member")).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.updateMemberRole("m_3", "owner")).rejects.toMatchObject({
      status: 403,
    });
    await expect(api.updateMemberRole("m_3", "admin")).resolves.toMatchObject({
      role: "admin",
    });
  });

  it("creates and revokes invites by link and by GitHub handle", async () => {
    const { api, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const link = await api.createInvite("w_oss", {
      kind: "link",
      role: "member",
    });
    const gh = await api.createInvite("w_oss", {
      kind: "github",
      role: "viewer",
      githubHandle: "@octocat",
    });
    expect(gh.githubHandle).toBe("octocat");
    expect(link.githubHandle).toBeNull();
    expect((await api.listInvites("w_oss")).map((i) => i.id)).toEqual([
      link.id,
      gh.id,
    ]);
    await api.revokeInvite(link.id);
    expect((await api.listInvites("w_oss")).map((i) => i.id)).toEqual([gh.id]);
    expect(events.map((e) => e.type)).toEqual([
      "invite.created",
      "invite.created",
      "invite.revoked",
    ]);
    await expect(
      api.createInvite("w_oss", {
        kind: "github",
        role: "member",
        githubHandle: "not valid!",
      }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe("MockApi workspaces and projects", () => {
  it("creates a workspace with the caller as owner", async () => {
    const { api } = make();
    const ws = await api.createWorkspace({ name: " Side ", slug: "side" });
    expect(ws).toMatchObject({ name: "Side", slug: "side" });
    expect((await api.listWorkspaces()).map((w) => w.id)).toContain(ws.id);
    const members = await api.listMembers(ws.id);
    expect(members).toMatchObject([{ userId: "u_diorio", role: "owner" }]);
  });

  it("rejects a taken or malformed workspace slug", async () => {
    const { api } = make();
    await expect(
      api.createWorkspace({ name: "x", slug: "oss-house" }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.createWorkspace({ name: "x", slug: "Not A Slug" }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("treats slugs of app routes as taken, like the API", async () => {
    const { api } = make();
    await expect(
      api.createWorkspace({ name: "x", slug: "new" }),
    ).rejects.toMatchObject({ status: 409, code: "taken" });
  });

  it("creates a project numbered from 1 and publishes project.created", async () => {
    const { api, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const project = await api.createProject("w_oss", {
      name: "Docs",
      key: "doc",
    });
    expect(project).toMatchObject({ key: "DOC", slug: "doc", name: "Docs" });
    expect(events).toEqual([{ ...meta, type: "project.created", project }]);
    const task = await api.createTask(project.id, { title: "first" });
    expect(task.identifier).toBe("DOC-1");
  });

  it("rejects a taken project key and a member creating projects", async () => {
    const { api, persistence } = make();
    await expect(
      api.createProject("w_oss", { name: "x", key: "OSS" }),
    ).rejects.toMatchObject({ status: 409 });
    actAs(persistence, "u_marina");
    await expect(
      api.createProject("w_oss", { name: "x", key: "NEW" }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe("MockApi accepting invites", () => {
  it("joins with a GitHub invite for that handle and uses it up", async () => {
    const { api, persistence, events, listen } = make();
    listen(topics.workspace("w_me"));
    const invite = await api.createInvite("w_me", {
      kind: "github",
      role: "member",
      githubHandle: "luan",
    });
    actAs(persistence, "u_luan");
    const ws = await api.acceptInvite(invite.token);
    expect(ws.id).toBe("w_me");
    expect((await api.listWorkspaces()).map((w) => w.id)).toContain("w_me");
    expect(events.map((e) => e.type)).toEqual([
      "invite.created",
      "member.added",
      "invite.revoked",
    ]);
    await expect(api.acceptInvite(invite.token)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("refuses a GitHub invite meant for someone else", async () => {
    const { api, persistence } = make();
    const invite = await api.createInvite("w_me", {
      kind: "github",
      role: "member",
      githubHandle: "luan",
    });
    actAs(persistence, "u_caio");
    await expect(api.acceptInvite(invite.token)).rejects.toMatchObject({
      status: 403,
    });
  });

  it("keeps a link invite for the next person, and is a no-op for a member", async () => {
    const { api, persistence } = make();
    const invite = await api.createInvite("w_me", {
      kind: "link",
      role: "viewer",
    });
    actAs(persistence, "u_luan");
    await api.acceptInvite(invite.token);
    actAs(persistence, "u_caio");
    await api.acceptInvite(invite.token);
    await api.acceptInvite(invite.token);
    const members = await api.listMembers("w_me");
    expect(members.filter((m) => m.userId === "u_caio")).toMatchObject([
      { role: "viewer" },
    ]);
  });
});

describe("MockApi invite links with limits", () => {
  it("sets the expiry on the server from the hours asked for", async () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const { api } = make({ now: () => now });
    const invite = await api.createInvite("w_me", {
      kind: "link",
      role: "member",
      expiresInHours: 24,
      maxUses: 30,
    });
    expect(invite).toMatchObject({
      expiresAt: "2026-12-02T12:00:00.000Z",
      maxUses: 30,
      uses: 0,
    });
  });

  it("defaults a link to 7 days and no use limit, and a GitHub invite to one use", async () => {
    const now = new Date("2026-12-01T12:00:00Z");
    const { api } = make({ now: () => now });
    const link = await api.createInvite("w_me", {
      kind: "link",
      role: "member",
    });
    expect(link).toMatchObject({
      expiresAt: "2026-12-08T12:00:00.000Z",
      maxUses: null,
    });
    const gh = await api.createInvite("w_me", {
      kind: "github",
      role: "member",
      githubHandle: "luan",
      expiresInHours: null,
      maxUses: 30,
    });
    expect(gh).toMatchObject({ expiresAt: null, maxUses: 1 });
  });

  it("counts uses, announces them, and is used up at its limit", async () => {
    const { api, persistence, events, listen } = make();
    listen(topics.workspace("w_me"));
    const invite = await api.createInvite("w_me", {
      kind: "link",
      role: "viewer",
      maxUses: 2,
    });
    actAs(persistence, "u_luan");
    await api.acceptInvite(invite.token);
    actAs(persistence, "u_marina");
    await api.acceptInvite(invite.token);
    actAs(persistence, "u_caio");
    await expect(api.acceptInvite(invite.token)).rejects.toMatchObject({
      status: 404,
    });
    expect(events.map((e) => e.type)).toEqual([
      "invite.created",
      "member.added",
      "invite.updated",
      "member.added",
      "invite.revoked",
    ]);
  });

  it("refuses an expired link and hides it from the pending list", async () => {
    let now = new Date("2026-12-01T12:00:00Z");
    const { api, persistence } = make({ now: () => now });
    const invite = await api.createInvite("w_me", {
      kind: "link",
      role: "member",
      expiresInHours: 1,
    });
    now = new Date("2026-12-01T13:00:00Z");
    expect(await api.listInvites("w_me")).toEqual([]);
    actAs(persistence, "u_luan");
    await expect(api.acceptInvite(invite.token)).rejects.toMatchObject({
      status: 410,
      code: "expired",
    });
  });

  it("rejects limits outside the offered range", async () => {
    const { api } = make();
    for (const limits of [
      { maxUses: 0 },
      { maxUses: 1.5 },
      { expiresInHours: 0 },
      { expiresInHours: 24 * 366 },
    ]) {
      await expect(
        api.createInvite("w_me", { kind: "link", role: "member", ...limits }),
      ).rejects.toMatchObject({ status: 422 });
    }
  });
});

describe("MockApi accepting an invite as a member", () => {
  it("uses up a GitHub invite sent to someone already in the workspace", async () => {
    const { api, persistence, events, listen } = make();
    listen(topics.workspace("w_oss"));
    const invite = await api.createInvite("w_oss", {
      kind: "github",
      role: "member",
      githubHandle: "luan",
    });
    actAs(persistence, "u_luan");
    expect((await api.acceptInvite(invite.token)).id).toBe("w_oss");
    actAs(persistence, "u_diorio");
    expect(await api.listInvites("w_oss")).toEqual([]);
    expect(events.map((e) => e.type)).toEqual([
      "invite.created",
      "invite.revoked",
    ]);
  });
});

describe("MockApi access tokens", () => {
  it("shows the secret once and lists the token without it", async () => {
    const { api } = make();
    const { token, secret } = await api.createAccessToken({
      name: "claude code",
      scope: "write",
      expiresAt: null,
    });
    expect(secret.length).toBeGreaterThanOrEqual(32);
    const list = await api.listAccessTokens();
    expect(list).toEqual([token]);
    expect(JSON.stringify(list)).not.toContain(secret);
  });

  it("lists only the caller's tokens and revokes only their own", async () => {
    const { api, persistence } = make();
    const { token } = await api.createAccessToken({
      name: "bot",
      scope: "read",
      expiresAt: null,
    });
    actAs(persistence, "u_luan");
    expect(await api.listAccessTokens()).toEqual([]);
    await expect(api.revokeAccessToken(token.id)).rejects.toMatchObject({
      status: 404,
    });
    actAs(persistence, "u_diorio");
    await api.revokeAccessToken(token.id);
    expect(await api.listAccessTokens()).toEqual([]);
  });

  it("requires a name", async () => {
    const { api } = make();
    await expect(
      api.createAccessToken({ name: " ", scope: "read", expiresAt: null }),
    ).rejects.toMatchObject({ status: 422 });
  });
});
