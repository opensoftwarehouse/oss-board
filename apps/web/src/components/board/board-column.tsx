"use client";

import { useDroppable } from "@dnd-kit/react";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { StatusIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import { useT } from "@/i18n/use-t";
import type { Status } from "@/lib/api/types";

export function BoardColumn({
  status,
  count,
  canEdit,
  onCompose,
  onPick,
  children,
}: {
  status: Status;
  count: number;
  canEdit: boolean;
  onCompose: () => void;
  /** A press on the column itself, not on one of its cards */
  onPick: () => void;
  children: ReactNode;
}) {
  const t = useT();
  // Lower priority than cards, so hovering a card wins and an empty column
  // (or the gap under the last card) still accepts the drop.
  const { ref } = useDroppable({
    id: status,
    type: "column",
    accept: "item",
    collisionPriority: 1,
  });
  const name = t.components.status[status];

  return (
    <section
      className="rounded-lane bg-foreground/[0.03] flex min-h-0 min-w-0 flex-col"
      aria-label={name}
      data-column={status}
      onPointerDown={(e) => {
        if (!(e.target as Element).closest("[data-task-card]")) onPick();
      }}
    >
      <header className="flex h-10 shrink-0 items-center gap-2 px-3">
        <StatusIcon status={status} />
        <h2 className="flex-1 truncate text-[0.8125rem] font-medium">{name}</h2>
        <span
          className="num text-muted-foreground text-[0.6875rem]"
          role="img"
          aria-label={t.components.board.column.count({ count: String(count) })}
          data-testid={`count-${status}`}
        >
          {count}
        </span>
        {canEdit && (
          <Tip
            label={t.components.board.column.addIn({ status: name })}
            shortcut="C"
          >
            <button
              type="button"
              onClick={onCompose}
              aria-label={t.components.board.column.addIn({ status: name })}
              className="text-muted-foreground hover:bg-foreground/6 hover:text-foreground -mr-1 grid size-6 place-items-center rounded-full"
            >
              <Plus className="size-3.5" />
            </button>
          </Tip>
        )}
      </header>

      <div ref={ref} className="min-h-0 flex-1 overflow-y-auto px-1.5">
        <div className="flex flex-col gap-1.5">{children}</div>
        {count === 0 && (
          <p className="label text-muted-foreground px-1.5 py-4">
            {t.components.board.column.empty}
          </p>
        )}
        {canEdit && (
          <button
            type="button"
            onClick={onCompose}
            className="rounded-card text-muted-foreground hover:bg-foreground/4 hover:text-foreground mt-1.5 flex h-9 w-full items-center gap-2 px-3 text-[0.8125rem]"
          >
            <Plus className="size-3.5" />
            {t.components.board.column.add}
          </button>
        )}
        <div className="h-24" aria-hidden />
      </div>
    </section>
  );
}
