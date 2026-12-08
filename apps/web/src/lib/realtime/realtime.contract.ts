import { afterEach, describe, expect, it } from "vitest";
import type { Realtime, RealtimeEvent } from "./types";

/**
 * Behaviour every Realtime implementation must have. `connect` returns two
 * independent clients on the same backend (two tabs, or two sockets). Run it
 * from a *.test.ts file:
 *
 *   realtimeContract("broadcast", () => [new BroadcastRealtime(n), ...]);
 *
 * The future WebSocket implementation must pass it unchanged.
 */
export function realtimeContract(
  name: string,
  connect: () => [Realtime, Realtime],
) {
  describe(`Realtime contract: ${name}`, () => {
    const open: Realtime[] = [];
    const pair = () => {
      const clients = connect();
      open.push(...clients);
      return clients;
    };
    afterEach(() => {
      for (const c of open.splice(0)) c.close();
    });

    const event = (id: string): RealtimeEvent => ({
      id: `e_${id}`,
      actorId: "u1",
      type: "task.deleted",
      version: 1,
      taskId: id,
      projectId: "p1",
    });

    // Long enough for an asynchronous transport to deliver.
    const settle = (ms = 60) => new Promise((r) => setTimeout(r, ms));

    it("delivers a published event to another client on the same topic", async () => {
      const [a, b] = pair();
      const got: RealtimeEvent[] = [];
      b.subscribe("t", (e) => got.push(e));
      await settle();
      a.publish("t", event("x"));
      await settle();
      expect(got).toEqual([event("x")]);
    });

    it("does not deliver events from other topics", async () => {
      const [a, b] = pair();
      const got: RealtimeEvent[] = [];
      b.subscribe("t", (e) => got.push(e));
      await settle();
      a.publish("other", event("x"));
      await settle();
      expect(got).toEqual([]);
    });

    it("keeps publish order", async () => {
      const [a, b] = pair();
      const got: string[] = [];
      b.subscribe("t", (e) => {
        if (e.type === "task.deleted") got.push(e.taskId);
      });
      await settle();
      for (const id of ["1", "2", "3", "4"]) a.publish("t", event(id));
      await settle();
      expect(got).toEqual(["1", "2", "3", "4"]);
    });

    it("stops delivering after unsubscribe", async () => {
      const [a, b] = pair();
      const got: RealtimeEvent[] = [];
      const off = b.subscribe("t", (e) => got.push(e));
      await settle();
      a.publish("t", event("1"));
      await settle();
      off();
      a.publish("t", event("2"));
      await settle();
      expect(got).toEqual([event("1")]);
    });

    it("fans out to every subscriber of the topic", async () => {
      const [a, b] = pair();
      const first: RealtimeEvent[] = [];
      const second: RealtimeEvent[] = [];
      b.subscribe("t", (e) => first.push(e));
      b.subscribe("t", (e) => second.push(e));
      await settle();
      a.publish("t", event("1"));
      await settle();
      expect(first).toHaveLength(1);
      expect(second).toHaveLength(1);
    });

    it("delivers a copy, not a shared reference", async () => {
      const [a, b] = pair();
      const sent = event("1");
      let received: RealtimeEvent | undefined;
      b.subscribe("t", (e) => {
        received = e;
      });
      await settle();
      a.publish("t", sent);
      await settle();
      expect(received).toEqual(sent);
      expect(received).not.toBe(sent);
    });
  });
}
