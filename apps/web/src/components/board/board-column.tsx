"use client";

import { useDroppable } from "@dnd-kit/react";
import { Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { StatusIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import { useT } from "@/i18n/use-t";
import type { Status } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function BoardColumn({
  status,
  count,
  canEdit,
  composing,
  onCompose,
  onCloseComposer,
  onCreate,
  onPick,
  children,
}: {
  status: Status;
  count: number;
  canEdit: boolean;
  composing: boolean;
  onCompose: () => void;
  onCloseComposer: () => void;
  onCreate: (title: string) => void;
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
        {composing && (
          <Composer onCreate={onCreate} onClose={onCloseComposer} />
        )}
        {count === 0 && !composing && (
          <p className="label text-muted-foreground px-1.5 py-4">
            {t.components.board.column.empty}
          </p>
        )}
        {canEdit && !composing && (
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

/** Stays open after Enter so a run of tasks can be typed without reaching for the mouse. */
function Composer({
  onCreate,
  onClose,
}: {
  onCreate: (title: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const [title, setTitle] = useState("");
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);

  const submit = () => {
    const value = title.trim();
    if (!value) return false;
    onCreate(value);
    setTitle("");
    return true;
  };

  return (
    <div className="rounded-card bg-background mt-1.5 border px-3 py-2.5">
      <input
        ref={ref}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t.components.board.composer.placeholder}
        aria-label={t.components.board.composer.placeholder}
        className={cn(
          "placeholder:text-muted-foreground w-full bg-transparent text-[0.8125rem] outline-none",
        )}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            onClose();
          }
        }}
        onBlur={() => {
          // Leaving with text in the box keeps it rather than dropping it
          submit();
          onClose();
        }}
      />
      <p className="label text-muted-foreground mt-1.5">
        {t.components.board.composer.hint}
      </p>
    </div>
  );
}
