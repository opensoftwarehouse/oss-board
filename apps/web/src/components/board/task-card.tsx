"use client";

import { useSortable } from "@dnd-kit/react/sortable";
import { Check } from "lucide-react";
import { useRef } from "react";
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
  landed,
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
  /** Just dropped into Done by pointer: the check pops */
  landed?: boolean;
  draggable: boolean;
  onOpen: (task: Task) => void;
  onFocus: (task: Task) => void;
}) {
  const t = useT();
  const pending = isPending(task);
  // Measured once per hover so the spotlight does no layout work per move
  const box = useRef<DOMRect | null>(null);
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
      onPointerEnter={(e) => {
        box.current = e.currentTarget.getBoundingClientRect();
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || !box.current) return;
        const { style } = e.currentTarget;
        style.setProperty("--spot-x", `${e.clientX - box.current.left}px`);
        style.setProperty("--spot-y", `${e.clientY - box.current.top}px`);
      }}
      className="group/card relative cursor-default select-none text-left outline-none focus-visible:outline-none"
    >
      <div className="card-surface relative flex flex-col gap-1.5 rounded-card border px-3 py-2.5 group-hover/card:border-foreground/25 group-focus-visible/card:border-foreground/50 group-data-selected/card:border-foreground/30">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          aria-hidden
        >
          <div className="card-spot" />
          <div className="absolute inset-0 bg-foreground/5 opacity-0 group-focus-visible/card:opacity-100 group-data-selected/card:opacity-100" />
          <div className="absolute inset-y-2.5 left-0 w-[3px] rounded-r-full bg-brand opacity-0 group-focus-visible/card:opacity-100" />
        </div>
        <div className="relative flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            {task.status === "done" && (
              <span
                className={cn(
                  "relative grid size-3.5 place-items-center rounded-full bg-brand text-brand-foreground",
                  landed && "check-pop",
                )}
                aria-hidden
              >
                <Check className="size-2.5" strokeWidth={3} />
              </span>
            )}
            <span className="num text-[0.6875rem] text-muted-foreground">
              {task.identifier}
            </span>
          </span>
          {assignee ? (
            <UserAvatar user={assignee} className="size-5" />
          ) : (
            <span
              className="size-5 rounded-full border border-foreground/25 border-dashed"
              role="img"
              aria-label={t.components.unassigned}
            />
          )}
        </div>
        <p className="relative line-clamp-2 text-[0.8125rem] leading-snug [overflow-wrap:anywhere]">
          {task.title}
        </p>
        <div className="relative flex min-h-4 flex-wrap items-center gap-1.5">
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
              className="label rounded-full bg-foreground/5 px-2 text-[0.625rem] text-muted-foreground leading-4"
            >
              {label.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
