// @vitest-environment node
import { BroadcastRealtime } from "./broadcast";
import { MemoryBus, MemoryRealtime } from "./memory";
import { realtimeContract } from "./realtime.contract";

let n = 0;

realtimeContract("BroadcastChannel", () => {
  const name = `contract-${n++}`;
  return [new BroadcastRealtime(name), new BroadcastRealtime(name)];
});

realtimeContract("in-memory", () => {
  const bus = new MemoryBus();
  return [new MemoryRealtime(bus), new MemoryRealtime(bus)];
});
