"use client";

import { useSortable } from "@dnd-kit/react/sortable";
import { PriorityIcon } from "@/components/icons";
import { UserAvatar } from "@/components/user-avatar";
import { useT } from "@/i18n/use-t";
import { isPending } from "@/lib/api/hooks";
import type { Label, Status, Task, User } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function TaskCard({
  task,
  index,
  group,
  labels,
  assignee,
  selected,
  draggable,
  onOpen,
  onFocus,
}: {
  task: Task;
  index: number;
  /** The column the card is rendered in right now (changes mid-drag) */
  group: Status;
  labels: Label[];
  assignee: User | undefined;
  selected: boolean;
  draggable: boolean;
  onOpen: (task: Task) => void;
  onFocus: (task: Task) => void;
}) {
  const t = useT();
  const pending = isPending(task);
  const { ref, isDragging } = useSortable({
    id: task.id,
    index,
    group,
    type: "item",
    accept: "item",
    disabled: !draggable || pending,
  });

  return (
    // biome-ignore lint/a11y/useSemanticElements: dnd-kit needs the draggable to be this element
    // biome-ignore lint/a11y/useKeyWithClickEvents: Enter is handled by the board's shortcut handler
    <div
      ref={ref}
      role="button"
      tabIndex={0}
      data-task-card
      data-task-id={task.id}
      data-identifier={task.identifier}
      data-selected={selected || undefined}
      data-dragging={isDragging || undefined}
      aria-label={t.components.board.card.open({ id: task.identifier })}
      onClick={() => !pending && onOpen(task)}
      onFocus={() => onFocus(task)}
      className={cn(
        "group/card relative flex cursor-default select-none flex-col gap-1.5 border-b bg-background px-3 py-2.5 text-left outline-none hover:bg-foreground/4 focus-visible:bg-foreground/6 focus-visible:outline-none focus-visible:before:absolute focus-visible:before:inset-y-0 focus-visible:before:left-0 focus-visible:before:w-0.5 focus-visible:before:bg-[var(--brand)] data-selected:bg-foreground/6",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="num text-[0.6875rem] text-muted-foreground">
          {task.identifier}
        </span>
        {assignee ? (
          <UserAvatar user={assignee} className="size-5" />
        ) : (
          <span
            className="size-5 border border-foreground/25 border-dashed"
            role="img"
            aria-label={t.components.unassigned}
          />
        )}
      </div>
      <p className="line-clamp-2 text-[0.8125rem] leading-snug [overflow-wrap:anywhere]">
        {task.title}
      </p>
      <div className="flex min-h-4 flex-wrap items-center gap-1.5">
        <span
          className="text-muted-foreground"
          role="img"
          aria-label={t.components.priority[task.priority]}
        >
          <PriorityIcon priority={task.priority} />
        </span>
        {labels.map((label) => (
          <span
            key={label.id}
            className="label px-1.5 text-[0.625rem] text-muted-foreground leading-4 shadow-[inset_0_0_0_1px_var(--border)]"
          >
            {label.name}
          </span>
        ))}
      </div>
    </div>
  );
}
