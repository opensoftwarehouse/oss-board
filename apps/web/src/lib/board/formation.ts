import type { Priority, Task } from "@/lib/api/types";

/** What the column composer holds before the task exists. */
export type Draft = {
  title: string;
  priority: Priority;
  assigneeId: string | null;
  labelIds: string[];
};

export const blankDraft: Draft = {
  title: "",
  priority: "none",
  assigneeId: null,
  labelIds: [],
};

export const isBlank = (d: Draft) =>
  d.title.trim() === "" &&
  d.priority === "none" &&
  d.assigneeId === null &&
  d.labelIds.length === 0;

/**
 * Drops labels and people the workspace no longer has. Realtime can delete
 * one mid-draft: its chip vanishes, and the API refuses a deleted label.
 */
export function prune(
  d: Draft,
  labels: { id: string }[],
  members: { userId: string }[],
): Draft {
  const labelIds = d.labelIds.filter((id) => labels.some((l) => l.id === id));
  const gone =
    d.assigneeId !== null && !members.some((m) => m.userId === d.assigneeId);
  if (!gone && labelIds.length === d.labelIds.length) return d;
  return { ...d, labelIds, assigneeId: gone ? null : d.assigneeId };
}

// The mold is never empty: its rim shows before the first key
const FLOOR = 0.15;
// A title this long counts as written; longer ones add nothing
const TITLE_FULL = 24;

/**
 * How formed the draft is, FLOOR..1: the composer's dither condenses toward
 * a solid card as this rises. The title carries most of it; each property
 * set adds the rest, so a complete draft reads as a complete card.
 */
export function formation(d: Draft): number {
  const title = Math.min(1, d.title.trim().length / TITLE_FULL) * 0.45;
  const fields =
    (d.priority !== "none" ? 0.13 : 0) +
    (d.assigneeId ? 0.13 : 0) +
    (d.labelIds.length > 0 ? 0.14 : 0);
  return FLOOR + (1 - FLOOR) * ((title + fields) / 0.85);
}

/**
 * The number the next task in this project takes, the way the optimistic
 * create guesses it. The composer shows it as the card's id before Enter.
 */
export const nextNumber = (tasks: Pick<Task, "number">[]) =>
  Math.max(0, ...tasks.map((t) => t.number)) + 1;
