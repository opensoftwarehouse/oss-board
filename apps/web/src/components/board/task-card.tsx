"use client";

import { useSortable } from "@dnd-kit/react/sortable";
import { Check } from "lucide-react";
import { useState } from "react";
import { PriorityIcon } from "@/components/icons";
import { UserAvatar } from "@/components/user-avatar";
import { useT } from "@/i18n/use-t";
import { isPending } from "@/lib/api/hooks";
import type { Label, Status, Task, User } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { CardDither } from "./card-dither";
import { LabelTag } from "./label-tag";

const stillMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  // Where a mouse entered, so the dither's first frame starts under it
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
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
        if (e.pointerType !== "mouse" || e.buttons || stillMotion()) return;
        const r = e.currentTarget.getBoundingClientRect();
        setHover({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onPointerLeave={() => setHover(null)}
      className="group/card relative cursor-pointer text-left outline-none select-none focus-visible:outline-none"
    >
      <div className="card-surface rounded-card group-hover/card:border-foreground/25 group-focus-visible/card:border-foreground/50 group-data-selected/card:border-foreground/30 relative flex flex-col gap-1.5 border px-3 py-2.5">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          aria-hidden
        >
          {hover && !isDragging && <CardDither x={hover.x} y={hover.y} />}
          <div className="bg-foreground/5 absolute inset-0 opacity-0 group-focus-visible/card:opacity-100 group-data-selected/card:opacity-100" />
          <div className="bg-brand absolute inset-y-2.5 left-0 w-[3px] rounded-r-full opacity-0 group-focus-visible/card:opacity-100" />
        </div>
        <div className="relative flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            {task.status === "done" && (
              <span
                className={cn(
                  "text-background relative grid size-3.5 place-items-center rounded-full bg-(--status-done)",
                  landed && "check-pop",
                )}
                aria-hidden
              >
                <Check className="size-2.5" strokeWidth={3} />
              </span>
            )}
            <span className="num text-muted-foreground text-[0.6875rem]">
              {task.identifier}
            </span>
          </span>
          {assignee ? (
            <UserAvatar user={assignee} className="size-5" />
          ) : (
            <span
              className="border-foreground/25 size-5 rounded-full border border-dashed"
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
            <LabelTag key={label.id} label={label} />
          ))}
        </div>
      </div>
    </div>
  );
}
