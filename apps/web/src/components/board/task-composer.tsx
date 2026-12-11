"use client";

import { Check } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { PriorityIcon } from "@/components/icons";
import { Kbd } from "@/components/ui/kbd";
import { UserAvatar } from "@/components/user-avatar";
import { useT } from "@/i18n/use-t";
import { type Label, type Member, PRIORITIES, TEXT_MAX } from "@/lib/api/types";
import { type Draft, formation } from "@/lib/board/formation";
import { cn } from "@/lib/utils";
import { ComposerDither } from "./composer-dither";
import { LabelTag } from "./label-tag";

type Slot = "priority" | "assignee" | "labels";
// Tab walks these in a loop; Esc is the way out
const STOPS = ["title", "priority", "assignee", "labels"] as const;
type Stop = (typeof STOPS)[number];

const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Creating a task in its column: a card mold in dither that condenses as the
 * draft fills in. Tab walks title, priority, assignee and labels; each slot's
 * picker opens under the card and takes keys (0-4, arrows, a letter, Space).
 * Enter creates and stays for the next one; Shift+Enter also opens the panel.
 * The draft is the board's, so closing keeps it.
 */
export function TaskComposer({
  identifier,
  labels,
  members,
  draft,
  onDraft,
  onCreate,
  onClose,
}: {
  /** The id the task will most likely get, shown before it exists */
  identifier: string;
  labels: Label[];
  members: Member[];
  draft: Draft;
  onDraft: (draft: Draft) => void;
  /** Only called with a title; `open` asks for the panel once it exists */
  onCreate: (open: boolean) => void;
  onClose: () => void;
}) {
  const t = useT();
  const C = t.components.board.composer;
  const P = t.components.board.panel;
  const [open, setOpen] = useState<Slot | null>(null);
  const [row, setRow] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const slots = useRef<Record<Slot, HTMLButtonElement | null>>({
    priority: null,
    assignee: null,
    labels: null,
  });
  const close = useRef(onClose);
  close.current = onClose;
  const pickerId = useId();

  const edit = (patch: Partial<Draft>) => onDraft({ ...draft, ...patch });
  // realtime can delete labels under the picker; keep the row on a real one
  const active = Math.min(row, Math.max(0, labels.length - 1));
  const written = draft.title.trim() !== "";
  const assignee = members.find((m) => m.userId === draft.assigneeId);
  const chosen = labels.filter((l) => draft.labelIds.includes(l.id));
  const toggle = (id: string) =>
    edit({
      labelIds: draft.labelIds.includes(id)
        ? draft.labelIds.filter((x) => x !== id)
        : [...draft.labelIds, id],
    });

  // a kept draft reopens with the caret after its words
  useEffect(() => {
    const el = title.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // each create adds a card above, so the mold slides down: keep it in view
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per new id
  useEffect(() => {
    root.current?.scrollIntoView({ block: "nearest" });
  }, [identifier]);

  // a press anywhere else puts it away; the draft stays with the board
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close.current();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const stop = (s: Stop) => (s === "title" ? title.current : slots.current[s]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // Safari ends the composition before the Enter that confirms it, which
    // then arrives with keyCode 229
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const at = (e.target as HTMLElement).dataset.stop as Stop | undefined;
    if (!at) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (written) onCreate(e.shiftKey);
      // the next task starts at its title, wherever Enter was pressed
      title.current?.focus();
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const i = STOPS.indexOf(at);
      stop(
        STOPS[(i + (e.shiftKey ? STOPS.length - 1 : 1)) % STOPS.length],
      )?.focus();
      return;
    }
    // Ctrl+R, Cmd+C, Alt+← and the like stay the browser's
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const next = e.key === "ArrowDown" || e.key === "ArrowRight";
    const prev = e.key === "ArrowUp" || e.key === "ArrowLeft";
    if (at === "priority") {
      const n = PRIORITIES.length;
      let i = PRIORITIES.indexOf(draft.priority);
      if (/^[0-4]$/.test(e.key)) i = Number(e.key);
      else if (next) i = (i + 1) % n;
      else if (prev) i = (i + n - 1) % n;
      else return;
      e.preventDefault();
      edit({ priority: PRIORITIES[i] });
    } else if (at === "assignee") {
      const ids = [null, ...members.map((m) => m.userId)];
      let i = ids.indexOf(draft.assigneeId);
      if (next) i = (i + 1) % ids.length;
      else if (prev) i = (i + ids.length - 1) % ids.length;
      else if (/^\p{L}$/u.test(e.key)) {
        // the same letter again goes to the next name with it
        const hits = members.flatMap((m, n) =>
          fold(m.user.name).startsWith(fold(e.key)) ? [n + 1] : [],
        );
        if (hits.length === 0) return;
        i = hits.find((h) => h > i) ?? hits[0];
      } else return;
      e.preventDefault();
      edit({ assigneeId: ids[i] });
    } else if (at === "labels" && labels.length > 0) {
      if (next) setRow((active + 1) % labels.length);
      else if (prev) setRow((active + labels.length - 1) % labels.length);
      else if (e.key === " ") toggle(labels[active].id);
      else return;
      e.preventDefault();
    }
  };

  // The option the slot's keys act on, announced through the slot: focus
  // stays on it, the select-only combobox pattern
  const optionId = (slot: Slot) => {
    if (slot === "labels")
      return labels.length > 0 ? `${pickerId}-${active}` : undefined;
    if (slot === "priority")
      return `${pickerId}-${PRIORITIES.indexOf(draft.priority)}`;
    return `${pickerId}-${members.findIndex((m) => m.userId === draft.assigneeId) + 1}`;
  };
  const listed = (slot: Slot) =>
    open === slot && (slot !== "labels" || labels.length > 0);

  // Safari does not focus a clicked button, and focus is what opens a picker
  const slotProps = (slot: Slot, label: string) => ({
    ref: (el: HTMLButtonElement | null) => {
      slots.current[slot] = el;
    },
    type: "button" as const,
    role: "combobox" as const,
    "data-stop": slot,
    "aria-label": label,
    "aria-expanded": listed(slot),
    "aria-controls": listed(slot) ? pickerId : undefined,
    "aria-activedescendant": listed(slot) ? optionId(slot) : undefined,
    onFocus: () => setOpen(slot),
    onClick: (e: MouseEvent<HTMLButtonElement>) => e.currentTarget.focus(),
  });

  const priorityName = t.components.priority[draft.priority];
  const nearLimit = draft.title.length >= TEXT_MAX.title - 50;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keys bubble up from the title and slot buttons
    <div ref={root} data-board-composer className="mt-1.5" onKeyDown={onKey}>
      <div
        className="composer rounded-card relative flex flex-col gap-1.5 px-3 py-2.5"
        style={{ "--formed": formation(draft) } as CSSProperties}
        data-testid="composer"
      >
        <ComposerDither density={formation(draft)} />
        <div className="relative flex items-center justify-between gap-2">
          <span
            className={cn(
              "num text-muted-foreground text-[0.6875rem]",
              !written && "opacity-40",
            )}
          >
            {identifier}
          </span>
          <button
            {...slotProps(
              "assignee",
              `${P.assignee}: ${assignee?.user.name ?? t.components.unassigned}`,
            )}
            className="rounded-full"
          >
            {assignee ? (
              <UserAvatar user={assignee.user} className="size-5" />
            ) : (
              <span className="border-foreground/30 block size-5 rounded-full border border-dashed" />
            )}
          </button>
        </div>
        <textarea
          ref={title}
          data-stop="title"
          rows={1}
          value={draft.title}
          maxLength={TEXT_MAX.title}
          placeholder={C.placeholder}
          aria-label={C.placeholder}
          onFocus={() => setOpen(null)}
          // one line, as the card shows it: a pasted break becomes a space
          onChange={(e) => edit({ title: e.target.value.replace(/\n/g, " ") })}
          className="placeholder:text-muted-foreground/70 relative [field-sizing:content] w-full resize-none bg-transparent text-[0.8125rem] leading-snug [overflow-wrap:anywhere] outline-none"
        />
        <div className="relative flex min-h-4 flex-wrap items-center gap-1.5">
          <button
            {...slotProps("priority", `${P.priority}: ${priorityName}`)}
            className="text-muted-foreground rounded-sm"
          >
            {draft.priority === "none" ? (
              <span className="border-foreground/30 block size-3.5 rounded-[4px] border border-dashed" />
            ) : (
              <PriorityIcon priority={draft.priority} />
            )}
          </button>
          <button
            {...slotProps(
              "labels",
              `${P.labels}: ${chosen.map((l) => l.name).join(", ") || P.noLabels}`,
            )}
            className="flex flex-wrap items-center gap-1.5 rounded-full"
          >
            {chosen.length === 0 ? (
              <span className="tag border-foreground/30 text-muted-foreground block rounded-full border border-dashed px-2">
                {P.labels}
              </span>
            ) : (
              chosen.map((l) => <LabelTag key={l.id} label={l} />)
            )}
          </button>
        </div>
      </div>

      {open && !listed(open) && (
        <p className="text-muted-foreground mt-1.5 px-1 text-[0.8125rem]">
          {P.noLabels}
        </p>
      )}
      {open && listed(open) && (
        <Picker id={pickerId} label={P[open]}>
          {open === "priority" &&
            PRIORITIES.map((p, i) => (
              <Option
                key={p}
                id={`${pickerId}-${i}`}
                selected={draft.priority === p}
                active={draft.priority === p}
                onPick={() => edit({ priority: p })}
              >
                <PriorityIcon priority={p} />
                {t.components.priority[p]}
                <Kbd className="ml-auto">{i}</Kbd>
              </Option>
            ))}
          {open === "assignee" &&
            [null, ...members].map((m, i) => (
              <Option
                key={m?.userId ?? "none"}
                id={`${pickerId}-${i}`}
                selected={draft.assigneeId === (m?.userId ?? null)}
                active={draft.assigneeId === (m?.userId ?? null)}
                onPick={() => edit({ assigneeId: m?.userId ?? null })}
              >
                {m ? (
                  <UserAvatar user={m.user} className="size-4" />
                ) : (
                  <span className="border-foreground/30 size-4 rounded-full border border-dashed" />
                )}
                {m?.user.name ?? t.components.unassigned}
              </Option>
            ))}
          {open === "labels" &&
            labels.map((l, i) => (
              <Option
                key={l.id}
                id={`${pickerId}-${i}`}
                selected={draft.labelIds.includes(l.id)}
                active={active === i}
                onPick={() => {
                  setRow(i);
                  toggle(l.id);
                }}
              >
                <Check
                  className={cn(
                    "size-3.5",
                    !draft.labelIds.includes(l.id) && "invisible",
                  )}
                />
                <LabelTag label={l} />
              </Option>
            ))}
        </Picker>
      )}

      <p className="label text-muted-foreground mt-1.5 flex gap-2 px-1">
        <span className="flex-1">{C.hint}</span>
        {nearLimit && (
          <span className="num">
            {draft.title.length}/{TEXT_MAX.title}
          </span>
        )}
      </p>
    </div>
  );
}

function Picker({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // it opens under the card, often past the column's fold
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div
      ref={ref}
      id={id}
      role="listbox"
      aria-label={label}
      className="bg-popover rounded-card mt-1.5 grid max-h-52 gap-px overflow-y-auto border p-1"
    >
      {children}
    </div>
  );
}

function Option({
  id,
  selected,
  active,
  onPick,
  children,
}: {
  id: string;
  selected: boolean;
  /** The row the slot's keys act on */
  active: boolean;
  onPick: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // arrows can walk past the list's own scroll height
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the slot button keeps focus and takes the keys
    <div
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      // keep focus on the slot button, which owns the keys
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      className={cn(
        "flex min-h-7 cursor-pointer items-center gap-2 rounded-lg px-2 text-[0.8125rem]",
        active && "bg-foreground/8",
      )}
    >
      {children}
    </div>
  );
}
