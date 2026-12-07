// Bug: a demo agent kept acting after the board unmounted.
// Symptom: switching project with Agents on still moved a card on the old
// board. The abort landed while the cursor was gliding; the next sleep()
// subscribed to an already-aborted signal, never heard "abort", and resolved.
// Fixed in: fix(web) commit after 3d23e0a ("show simulated MCP agents").
import { describe, expect, it } from "vitest";
import { sleep } from "@/components/board/agents";

describe("regression: agent-sleeps-after-abort", () => {
  it("rejects at once when the signal is already aborted", async () => {
    const abort = new AbortController();
    abort.abort("unmounted");
    await expect(sleep(10, abort.signal)).rejects.toBe("unmounted");
  });
});
