"use client";

import {
  CircleDashed,
  SignalHigh,
  Tag,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PriorityIcon, StatusIcon } from "@/components/icons";
import { Landscape } from "@/components/scene/landscape";
import { pickLandscape } from "@/components/scene/landscapes";
import { Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { useLocale, useT } from "@/i18n/use-t";
import { isPending, useDeleteAttachment, useTask } from "@/lib/api/hooks";
import {
  type Label,
  type Member,
  PRIORITIES,
  type Priority,
  STATUSES,
  type Status,
  type Task,
  TEXT_MAX,
  type UpdateTaskInput,
} from "@/lib/api/types";
import {
  AttachmentThumb,
  LocalThumb,
  ThumbRow,
  useTaskImages,
} from "./attachments";
import { Markdown } from "./markdown";
import { Field, LabelsMenu, PickMenu } from "./task-fields";

/** Local draft that follows the server value until the user is editing. */
function useDraft(value: string) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  // The server value when editing began. Leaving a field the person did not
  // change must not save: compared with the current server value instead, a
  // newer text from someone else made the stale draft look like an edit.
  const base = useRef(value);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  return {
    draft,
    setDraft,
    begin: () => {
      editing.current = true;
      base.current = value;
    },
    /** Stops editing; returns the server value editing began from. */
    end: () => {
      editing.current = false;
      return base.current;
    },
  };
}

export function TaskPanel({
  task,
  labels,
  members,
  canEdit,
  instant,
  exiting,
  onUpdate,
  onDelete,
  onClose,
}: {
  task: Task;
  labels: Label[];
  members: Member[];
  canEdit: boolean;
  /** Opened from the keyboard: appear without animating */
  instant: boolean;
  exiting: boolean;
  onUpdate: (patch: UpdateTaskInput) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const t = useT();
  const root = useRef<HTMLElement>(null);
  const title = useDraft(task.title);
  // Lists carry no description; the panel loads it. A card still being
  // created has none yet and nothing on the server to load.
  const pending = isPending(task);
  const detail = useTask(pending ? undefined : task.id);
  const text = pending ? "" : detail.data?.description;
  const loaded = text !== undefined;
  const description = useDraft(text ?? "");
  const [preview, setPreview] = useState(!!text);
  const stored = detail.data?.attachments ?? [];
  const images = useTaskImages(task.id, stored.length);
  const removeImage = useDeleteAttachment(task.id);

  // A keyboard open lands focus in the panel so Esc and Tab work from there
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on open
  useEffect(() => {
    if (instant) root.current?.focus({ preventScroll: true });
  }, [task.id]);

  // Switching tasks keeps the panel mounted; start each one in its natural
  // mode, decided once its description has loaded
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the task or its load state changes
  useEffect(() => {
    if (loaded) setPreview(text.length > 0);
  }, [task.id, loaded]);

  const cover = pickLandscape(task.id);
  const locale = useLocale();
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  return (
    <aside
      ref={root}
      tabIndex={-1}
      aria-label={t.components.board.panel.label}
      data-testid="task-panel"
      data-instant={instant || undefined}
      data-exiting={exiting || undefined}
      className="panel task-panel absolute top-2 right-2 bottom-2 z-20 flex w-[min(30rem,calc(100%-1rem))] flex-col overflow-hidden rounded-2xl border outline-none"
      {...(canEdit && !pending ? images.region : {})}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        const target = e.target as HTMLElement;
        if (target.matches("input, textarea")) {
          // Leaving a field saves it; a second Esc closes the panel
          target.blur();
          root.current?.focus({ preventScroll: true });
        } else {
          onClose();
        }
      }}
    >
      {/* Each task gets its own procedural scene, picked from its id: the
          same task always opens on the same landscape */}
      <div className="task-cover">
        <Landscape
          key={task.id}
          name={cover.name}
          seed={cover.seed}
          cell={2}
          className="task-cover__scene"
        />
        <header className="relative flex items-center justify-between p-2">
          <span className="task-cover__glass num px-2 text-[0.75rem]">
            {task.identifier}
          </span>
          <div className="task-cover__glass flex items-center p-0.5">
            {canEdit && (
              <Tip label={t.components.board.panel.delete}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.components.board.panel.delete}
                  onClick={onDelete}
                >
                  <Trash2 />
                </Button>
              </Tip>
            )}
            <Tip label={t.components.board.panel.close} shortcut="Esc">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t.components.board.panel.close}
                onClick={onClose}
              >
                <X />
              </Button>
            </Tip>
          </div>
        </header>
        <span className="task-cover__caption num" aria-hidden>
          № {String(task.number).padStart(3, "0")} ·{" "}
          {t.components.board.panel.landscapes[cover.name]}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <div className="px-2 pt-1 pb-4">
          <textarea
            value={title.draft}
            rows={1}
            readOnly={!canEdit}
            aria-label={t.components.board.panel.title}
            onFocus={title.begin}
            onChange={(e) => title.setDraft(e.target.value.replace(/\n/g, " "))}
            maxLength={TEXT_MAX.title}
            onBlur={() => {
              const base = title.end();
              const next = title.draft.trim();
              if (!next || next === base.trim()) title.setDraft(task.title);
              else if (next !== task.title) onUpdate({ title: next });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            className="display [field-sizing:content] w-full resize-none bg-transparent text-2xl outline-none"
          />
        </div>

        <section
          aria-label={t.components.board.panel.properties}
          className="bg-foreground/[0.03] grid gap-0.5 rounded-xl p-1 shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <Field
            label={t.components.board.panel.status}
            icon={<CircleDashed />}
          >
            <PickMenu<Status>
              value={task.status}
              label={t.components.board.panel.status}
              disabled={!canEdit}
              onChange={(status) => onUpdate({ status })}
              options={STATUSES.map((s) => ({
                value: s,
                label: t.components.status[s],
                icon: <StatusIcon status={s} />,
              }))}
            />
          </Field>
          <Field
            label={t.components.board.panel.priority}
            icon={<SignalHigh />}
          >
            <PickMenu<Priority>
              value={task.priority}
              label={t.components.board.panel.priority}
              disabled={!canEdit}
              onChange={(priority) => onUpdate({ priority })}
              options={PRIORITIES.map((p) => ({
                value: p,
                label: t.components.priority[p],
                icon: <PriorityIcon priority={p} />,
              }))}
            />
          </Field>
          <Field label={t.components.board.panel.assignee} icon={<UserRound />}>
            <PickMenu<string>
              value={task.assigneeId ?? "none"}
              label={t.components.board.panel.assignee}
              disabled={!canEdit}
              onChange={(id) =>
                onUpdate({ assigneeId: id === "none" ? null : id })
              }
              options={[
                { value: "none", label: t.components.unassigned },
                ...members.map((m) => ({
                  value: m.userId,
                  label: m.user.name,
                  icon: <UserAvatar user={m.user} className="size-4" />,
                })),
              ]}
            />
          </Field>
          <Field label={t.components.board.panel.labels} icon={<Tag />}>
            <LabelsMenu
              labels={labels}
              value={task.labelIds}
              disabled={!canEdit}
              onChange={(labelIds) => onUpdate({ labelIds })}
            />
          </Field>
        </section>

        <div className="px-2 pt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[0.8125rem] font-medium">
              {t.components.board.panel.description}
            </span>
            {canEdit && (
              <div className="bg-foreground/5 flex rounded-lg p-0.5">
                {(
                  [
                    [false, t.components.board.panel.write],
                    [true, t.components.board.panel.preview],
                  ] as const
                ).map(([isPreview, name]) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={preview === isPreview}
                    onClick={() => setPreview(isPreview)}
                    className="label text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground h-6 rounded-md px-2.5 aria-pressed:shadow-[0_1px_2px_oklch(0_0_0/0.2)]"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!loaded && detail.isError ? (
            <div className="flex items-center gap-3 text-[0.8125rem]">
              <p className="text-muted-foreground">
                {t.components.board.panel.descriptionFailed}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => detail.refetch()}
              >
                {t.components.board.error.retry}
              </Button>
            </div>
          ) : !loaded ? (
            // Editing before the text arrives would save over it with a blank
            <p aria-busy className="text-muted-foreground text-[0.8125rem]">
              {t.components.board.panel.loadingDescription}
            </p>
          ) : preview || !canEdit ? (
            text.trim() ? (
              <Markdown source={text} />
            ) : (
              <p className="text-muted-foreground text-[0.8125rem]">
                {t.components.board.panel.nothingToPreview}
              </p>
            )
          ) : (
            <textarea
              // A refetch brings a newer text; typing over the old one meanwhile
              // would save it back over the newer one on blur
              readOnly={detail.isFetching}
              value={description.draft}
              rows={6}
              aria-label={t.components.board.panel.description}
              placeholder={t.components.board.panel.descriptionPlaceholder}
              onFocus={description.begin}
              onChange={(e) => description.setDraft(e.target.value)}
              maxLength={TEXT_MAX.description}
              onBlur={() => {
                const base = description.end();
                if (description.draft === base) description.setDraft(text);
                else if (description.draft !== text) {
                  onUpdate({ description: description.draft });
                }
              }}
              className="bg-foreground/[0.03] focus-visible:bg-foreground/5 [field-sizing:content] min-h-28 w-full resize-y rounded-xl p-3 font-mono text-[0.8125rem] leading-relaxed shadow-[inset_0_0_0_1px_var(--border)] outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--ring)]"
            />
          )}
        </div>

        {(stored.length > 0 ||
          images.pending.length > 0 ||
          (canEdit && !pending)) && (
          <section
            aria-label={t.components.board.attachments.title}
            className="flex flex-col gap-2 px-2 pt-6"
          >
            <h3 className="text-[0.8125rem] font-medium">
              {t.components.board.attachments.title}
            </h3>
            <ThumbRow
              over={images.over}
              onAdd={canEdit && !pending ? images.pick : undefined}
              hint={t.components.board.attachments.hint}
            >
              {stored.map((a) => (
                <AttachmentThumb
                  key={a.id}
                  attachment={a}
                  onRemove={
                    canEdit ? () => removeImage.mutate(a.id) : undefined
                  }
                />
              ))}
              {images.pending.map((p) => (
                <LocalThumb
                  key={p.key}
                  file={p.file}
                  state={p.state}
                  onRetry={() => images.retry(p)}
                  onRemove={() => images.dismiss(p.key)}
                />
              ))}
            </ThumbRow>
            {images.input}
            {images.rejected.length > 0 && (
              <ul role="alert" className="text-destructive-foreground text-xs">
                {images.rejected.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        <p className="text-muted-foreground px-2 pt-6 text-[0.75rem]">
          {t.components.board.panel.created}{" "}
          <span className="num">{date(task.createdAt)}</span>
          <span className="px-1.5">·</span>
          {t.components.board.panel.updated}{" "}
          <span className="num">{date(task.updatedAt)}</span>
        </p>
      </div>
    </aside>
  );
}
