"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { LabelTag } from "@/components/board/label-tag";
import { PriorityIcon } from "@/components/icons";
import { SettingsHeader } from "@/components/settings/settings-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/use-t";
import {
  isPending,
  useCreateLabel,
  useDeleteLabel,
  useLabels,
  useLabelTasks,
  useLabelUsage,
  useMe,
  useMembers,
  useProjects,
  useUpdateLabel,
  useWorkspaces,
} from "@/lib/api/hooks";
import { can } from "@/lib/api/permissions";
import {
  LABEL_COLORS,
  type Label,
  type LabelColor,
  TEXT_MAX,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** "new" is the editor for a label that does not exist yet. */
type Selection = string | "new" | null;
type Draft = { id: Selection; name: string; color: LabelColor };

const USED_IN_SHOWN = 4;

function Swatch({
  color,
  className,
}: {
  color: LabelColor;
  className?: string;
}) {
  return (
    <span
      className={cn("size-3 shrink-0 rounded-full", className)}
      style={{ background: `var(--label-${color})` }}
      aria-hidden
    />
  );
}

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function LabelsPage({ workspaceSlug }: { workspaceSlug: string }) {
  const t = useT();
  const L = t.components.labels;
  const workspace = useWorkspaces().data?.find((w) => w.slug === workspaceSlug);
  const workspaceId = workspace?.id ?? "";
  const labels = useLabels(workspace?.id);
  const usage = useLabelUsage(workspace?.id);
  const members = useMembers(workspace?.id);
  const me = useMe();
  const create = useCreateLabel(workspaceId);
  const update = useUpdateLabel(workspaceId);
  const remove = useDeleteLabel(workspaceId);

  const myRole = members.data?.find((m) => m.userId === me.data?.id)?.role;
  const canEdit = !!myRole && can.editTasks(myRole);

  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Selection>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // a label picked while the open one has unsaved changes waits here
  const [waiting, setWaiting] = useState<Selection>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const formId = useId();

  const all = labels.data ?? [];
  const shown = query.trim()
    ? all.filter((l) =>
        l.name.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : all;
  // the first label opens until someone picks; a deleted pick falls back too
  const selected: Selection =
    picked === "new" || all.some((l) => l.id === picked)
      ? picked
      : (all[0]?.id ?? (canEdit ? "new" : null));
  const label = all.find((l) => l.id === selected);

  const used = new Set(all.map((l) => l.color));
  const freshColour =
    LABEL_COLORS.find((c) => c !== "gray" && !used.has(c)) ?? "blue";
  const base = {
    name: label?.name ?? "",
    color: label?.color ?? freshColour,
  };
  const current = draft?.id === selected ? draft : { id: selected, ...base };
  const dirty =
    draft?.id === selected &&
    (draft.name !== base.name || draft.color !== base.color);
  const count = label ? (usage.data?.[label.id] ?? 0) : 0;

  const edit = (patch: Partial<Omit<Draft, "id">>) =>
    setDraft({ ...current, ...patch });

  const open = (next: Selection) => {
    if (next === selected) return;
    if (dirty) return setWaiting(next);
    setWaiting(null);
    setDraft(null);
    setPicked(next);
  };

  const discard = () => {
    setDraft(null);
    setWaiting(null);
  };

  const save = (then?: Selection) => {
    const name = current.name.trim();
    if (!canEdit || !name) return nameRef.current?.focus();
    if (selected === "new") {
      create.mutate(
        { name, color: current.color },
        { onSuccess: (saved) => then === undefined && setPicked(saved.id) },
      );
    } else if (label && dirty) {
      const patch = {
        ...(name !== label.name && { name }),
        ...(current.color !== label.color && { color: current.color }),
      };
      update.mutate({ id: label.id, patch });
    }
    setDraft(null);
    setWaiting(null);
    if (then !== undefined) setPicked(then);
  };

  const destroy = () => {
    if (!label) return;
    const index = all.indexOf(label);
    const next = all[index + 1] ?? all[index - 1];
    remove.mutate(label);
    discard();
    setPicked(next?.id ?? null);
  };

  // "/" searches and N starts a label, as on the board; never while typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key.toLowerCase() === "n" && canEdit) {
        e.preventDefault();
        open("new");
        requestAnimationFrame(() => nameRef.current?.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  // arrow keys walk the list, like a listbox
  const walk = (e: ReactKeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const at = shown.findIndex((l) => l.id === selected);
    const step = e.key === "ArrowDown" ? 1 : -1;
    const next = shown[Math.min(Math.max(at + step, 0), shown.length - 1)];
    if (!next) return;
    open(next.id);
    document.getElementById(`label-item-${next.id}`)?.focus();
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl">
        <SettingsHeader title={L.title} lead={L.lead} />

        {!canEdit && myRole && (
          <p className="text-muted-foreground border-b px-4 py-4 text-[0.8125rem] sm:px-8">
            {L.readOnly}
          </p>
        )}

        <div className="grid md:grid-cols-[17rem_minmax(0,1fr)]">
          <nav
            aria-label={L.title}
            className="flex min-w-0 flex-col gap-3 border-b px-4 py-4 sm:px-8 md:border-r md:border-b-0 md:px-4"
          >
            <div className="flex items-center gap-2">
              <Input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={L.search}
                aria-label={L.search}
                size="sm"
                start={<Search aria-hidden />}
                end={<Kbd>/</Kbd>}
              />
              {canEdit && (
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={L.newLabel}
                  aria-keyshortcuts="N"
                  title={`${L.newLabel} (N)`}
                  onClick={() => {
                    open("new");
                    requestAnimationFrame(() => nameRef.current?.focus());
                  }}
                >
                  <Plus />
                </Button>
              )}
            </div>

            <ul
              className="flex flex-col gap-0.5"
              data-testid="labels"
              onKeyDown={walk}
            >
              {labels.isPending ? (
                [0, 1, 2].map((i) => (
                  <li key={i} className="px-2 py-1.5">
                    <Skeleton className="h-5 w-40" />
                  </li>
                ))
              ) : all.length === 0 ? (
                <li className="text-muted-foreground px-2 py-1.5 text-[0.8125rem]">
                  {L.empty}
                </li>
              ) : shown.length === 0 ? (
                <li className="text-muted-foreground px-2 py-1.5 text-[0.8125rem]">
                  {L.noMatch({ query: query.trim() })}
                </li>
              ) : (
                shown.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      id={`label-item-${l.id}`}
                      data-testid={`label-${l.name}`}
                      aria-current={l.id === selected || undefined}
                      onClick={() => open(l.id)}
                      className="hover:bg-foreground/[0.03] aria-current:bg-foreground/[0.06] focus-visible:ring-ring grid h-8 w-full grid-cols-[0.75rem_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md px-2 text-left text-[0.8125rem] outline-none focus-visible:ring-2"
                    >
                      <Swatch color={l.color} />
                      <span className="truncate">{l.name}</span>
                      <span className="num text-muted-foreground text-[0.6875rem]">
                        {usage.data ? (usage.data[l.id] ?? 0) : ""}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
            <p className="text-muted-foreground mt-auto hidden items-center gap-1.5 text-xs md:flex">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {L.walk}
            </p>
          </nav>

          {selected && (
            <form
              aria-label={
                selected === "new" ? L.newLabel : L.edit({ name: base.name })
              }
              className="flex min-w-0 flex-col gap-6 px-4 py-6 sm:px-8"
              onSubmit={(e) => {
                e.preventDefault();
                save();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  save();
                } else if (e.key === "Escape" && (dirty || waiting !== null)) {
                  e.preventDefault();
                  discard();
                }
              }}
            >
              {waiting !== null && (
                <div
                  role="alert"
                  className="bg-foreground/[0.04] flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-3 py-2 text-[0.8125rem]"
                >
                  <span className="min-w-0 flex-1">
                    {L.unsaved({ name: base.name || L.newLabel })}
                  </span>
                  <Button size="xs" type="button" onClick={() => save(waiting)}>
                    {L.saveAndSwitch}
                  </Button>
                  <Button
                    size="xs"
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      const next = waiting;
                      discard();
                      setPicked(next);
                    }}
                  >
                    {L.discard}
                  </Button>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label
                  htmlFor={`${formId}-name`}
                  className="text-muted-foreground text-[0.8125rem]"
                >
                  {L.name}
                </label>
                <Input
                  id={`${formId}-name`}
                  ref={nameRef}
                  value={current.name}
                  onChange={(e) => edit({ name: e.target.value })}
                  placeholder={L.namePlaceholder}
                  disabled={!canEdit || (label && isPending(label))}
                  maxLength={TEXT_MAX.label}
                  aria-describedby={`${formId}-hint`}
                />
                <p
                  id={`${formId}-hint`}
                  className="text-muted-foreground text-xs"
                >
                  {L.nameHint}
                </p>
              </div>

              <fieldset className="flex flex-col gap-2" disabled={!canEdit}>
                <legend className="text-muted-foreground mb-2 text-[0.8125rem]">
                  {L.colourLegend}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {LABEL_COLORS.map((c) => (
                    <label
                      key={c}
                      title={L.colours[c]}
                      className="has-checked:ring-foreground has-focus-visible:ring-ring grid size-8 place-items-center rounded-lg border ring-offset-2 ring-offset-(--background) has-checked:ring-2 has-focus-visible:ring-2"
                    >
                      <input
                        type="radio"
                        name="colour"
                        value={c}
                        checked={current.color === c}
                        onChange={() => edit({ color: c })}
                        aria-label={L.colours[c]}
                        className="sr-only"
                      />
                      <Swatch color={c} className="size-4" />
                    </label>
                  ))}
                </div>
              </fieldset>

              <section className="flex flex-col gap-2">
                <h2 className="text-muted-foreground text-[0.8125rem]">
                  {L.preview}
                </h2>
                <CardPreview
                  labelId={label?.id}
                  draft={{
                    id: label?.id ?? "draft",
                    workspaceId,
                    name: current.name.trim() || L.namePlaceholder,
                    color: current.color,
                  }}
                />
              </section>

              {label && !isPending(label) && (
                <UsedIn
                  labelId={label.id}
                  workspaceSlug={workspaceSlug}
                  workspaceId={workspaceId}
                  count={count}
                />
              )}

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                  <Button type="submit" disabled={selected !== "new" && !dirty}>
                    {selected === "new" ? L.create : L.save}
                    <Kbd className="bg-primary-foreground/15 text-primary-foreground">
                      ⌘↵
                    </Kbd>
                  </Button>
                  {dirty && (
                    <Button type="button" variant="ghost" onClick={discard}>
                      {L.discard}
                      <Kbd>Esc</Kbd>
                    </Button>
                  )}
                  <span className="flex-1" />
                  {label && !isPending(label) && (
                    <Button
                      type="button"
                      variant="destructive-outline"
                      onClick={destroy}
                    >
                      {count === 0
                        ? L.delete
                        : count === 1
                          ? L.deleteUsedOne
                          : L.deleteUsed({ count: String(count) })}
                    </Button>
                  )}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/** How the label sits on a card: one it is on, else a sample. */
function CardPreview({
  draft,
  labelId,
}: {
  draft: Label;
  labelId: string | undefined;
}) {
  const t = useT();
  const tasks = useLabelTasks(labelId);
  const sample = tasks.data?.[0];
  return (
    <div className="bg-foreground/[0.03] grid place-items-center rounded-xl border px-4 py-6">
      <div className="card-surface rounded-card flex w-66 max-w-full flex-col gap-1.5 border px-3 py-2.5">
        <span className="num text-muted-foreground text-[0.6875rem]">
          {sample?.identifier ?? "OSS-1"}
        </span>
        <p className="line-clamp-2 text-[0.8125rem] leading-snug [overflow-wrap:anywhere]">
          {sample?.title ?? t.components.labels.sampleTitle}
        </p>
        <div className="flex min-h-4 flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground" aria-hidden>
            <PriorityIcon priority={sample?.priority ?? "medium"} />
          </span>
          <LabelTag label={draft} className="max-w-full truncate" />
        </div>
      </div>
    </div>
  );
}

function UsedIn({
  labelId,
  workspaceSlug,
  workspaceId,
  count,
}: {
  labelId: string;
  workspaceSlug: string;
  workspaceId: string;
  count: number;
}) {
  const t = useT();
  const L = t.components.labels;
  const tasks = useLabelTasks(labelId);
  const projects = useProjects(workspaceId);
  const slugOf = (projectId: string) =>
    projects.data?.find((p) => p.id === projectId)?.slug;
  const rows = tasks.data?.slice(0, USED_IN_SHOWN) ?? [];
  const rest = (tasks.data?.length ?? count) - rows.length;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-muted-foreground text-[0.8125rem]">
        {count === 0
          ? L.unused
          : count === 1
            ? L.usedInOne
            : L.usedIn({ count: String(count) })}
      </h2>
      {rows.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {rows.map((task) => {
            const slug = slugOf(task.projectId);
            const body = (
              <>
                <span className="num text-muted-foreground text-[0.6875rem]">
                  {task.identifier}
                </span>
                <span className="truncate">{task.title}</span>
                <span className="text-muted-foreground text-xs">
                  {t.components.status[task.status]}
                </span>
              </>
            );
            const row =
              "grid h-9 grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 px-3 text-[0.8125rem]";
            return (
              <li key={task.id}>
                {slug ? (
                  <Link
                    href={`/${workspaceSlug}/${slug}?task=${encodeURIComponent(task.identifier)}`}
                    className={cn(row, "hover:bg-foreground/[0.03]")}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={row}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {rest > 0 && (
        <p className="text-muted-foreground text-xs">
          {L.more({ count: String(rest) })}
        </p>
      )}
    </section>
  );
}
