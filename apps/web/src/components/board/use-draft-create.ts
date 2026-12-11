"use client";

import { useRef, useState } from "react";
import type {
  CreateTaskInput,
  Label,
  Member,
  Status,
  Task,
} from "@/lib/api/types";
import { blankDraft, type Draft, isBlank, prune } from "@/lib/board/formation";

/**
 * The composer's draft and what Enter does with it. The draft empties at
 * once, so the next task can be typed while this one saves. If the create
 * fails, the toast says so (useCreateTask) and the words come back: at once
 * when the composer is empty, else after the draft being typed is created.
 * A promise per call: mutate's own callbacks fire only for the latest call,
 * and Enter can create several before the first answers.
 */
export function useDraftCreate(
  create: (input: CreateTaskInput) => Promise<Task>,
  labels: Pick<Label, "id">[],
  members: Pick<Member, "userId">[],
) {
  const [raw, setRaw] = useState<Draft>(blankDraft);
  // what was last written, read by a create that fails before a re-render
  const latest = useRef(raw);
  const failed = useRef<Draft[]>([]);
  const setDraft = (next: Draft) => {
    latest.current = next;
    setRaw(next);
  };
  const draft = prune(raw, labels, members);

  const submit = (status: Status, onSaved?: (saved: Task) => void) => {
    const kept = draft;
    setDraft(failed.current.shift() ?? blankDraft);
    create({
      title: kept.title.trim(),
      status,
      priority: kept.priority,
      assigneeId: kept.assigneeId,
      labelIds: kept.labelIds,
    }).then(
      // a throw in here is not a failed create: the task exists
      (saved) => onSaved?.(saved),
      () => {
        if (isBlank(latest.current)) setDraft(kept);
        else failed.current.push(kept);
      },
    );
  };

  return { draft, setDraft, submit };
}
