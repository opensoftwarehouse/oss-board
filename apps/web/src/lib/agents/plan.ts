// Demo agents (ADR 0015): the next thing a simulated MCP agent does on a
// board. Pure, so it is tested without a DOM; the cursor layer animates it.

import { isPending } from "@/lib/api/hooks";
import type { Label, Priority, Status, Task } from "@/lib/api/types";
import { STATUSES } from "@/lib/api/types";

export type AgentAction =
  | { kind: "move"; task: Task; to: Status }
  | { kind: "label"; task: Task; label: Label }
  | { kind: "priority"; task: Task; to: Priority };

const RAISE: Partial<Record<Priority, Priority>> = {
  none: "low",
  low: "medium",
  medium: "high",
};

/**
 * Picks one task and one small change: advance its status one column, add a
 * label it lacks, or raise its priority. Never touches done, pending or
 * `busy` tasks (open in the panel, mid-drag, or claimed by another agent),
 * and never moves backwards, so a demo left running drifts toward Done.
 */
export function planAction(
  tasks: Task[],
  labels: Label[],
  busy: ReadonlySet<string>,
  random: () => number = Math.random,
): AgentAction | null {
  const open = tasks.filter(
    (t) => t.status !== "done" && !isPending(t) && !busy.has(t.id),
  );
  if (open.length === 0) return null;
  const task = open[Math.floor(random() * open.length)];
  const roll = random();

  const missing = labels.filter((l) => !task.labelIds.includes(l.id));
  if (roll < 0.2 && missing.length > 0) {
    return {
      kind: "label",
      task,
      label: missing[Math.floor(random() * missing.length)],
    };
  }
  const raised = RAISE[task.priority];
  if (roll < 0.35 && raised) return { kind: "priority", task, to: raised };

  return {
    kind: "move",
    task,
    to: STATUSES[STATUSES.indexOf(task.status) + 1],
  };
}
