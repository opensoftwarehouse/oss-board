// Bug: any member, viewers included, could read every live invite link (an
// admin one too) from the list or from the invite.created event, and join
// from a second account with that role.
// Symptom: GET invites asked only for membership, and the events carried the
// token on the workspace topic every member hears. Fixed in the API and here
// in the mock, which mirrors it. Found in an audit on 2026-12-10.
import { describe, expect, it } from "vitest";
import { MemoryPersistence, MockApi } from "@/lib/api/mock";
import { createSeed } from "@/lib/api/seed";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import { type RealtimeEvent, topics } from "@/lib/realtime/types";

describe("regression: viewer-cannot-read-invite-links", () => {
  it("refuses the list to a viewer and keeps links out of events", async () => {
    const persistence = new MemoryPersistence();
    const bus = new MemoryBus();
    const api = new MockApi({
      latencyMs: 0,
      persistence,
      realtime: new MemoryRealtime(bus),
    });
    const heard: RealtimeEvent[] = [];
    new MemoryRealtime(bus).subscribe(topics.workspace("w_oss"), (e) =>
      heard.push(e),
    );
    await api.createInvite("w_oss", { kind: "link", role: "admin" });
    expect(heard[0]).toMatchObject({ type: "invite.created" });
    expect(
      heard[0] && "invite" in heard[0] && heard[0].invite,
    ).not.toHaveProperty("token");

    persistence.write({
      ...(persistence.read() ?? createSeed()),
      meId: "u_caio",
    });
    await expect(api.listInvites("w_oss")).rejects.toMatchObject({
      status: 403,
    });
  });
});
