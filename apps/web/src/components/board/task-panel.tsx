"use client";

import { Trash2, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { PriorityIcon, StatusIcon } from "@/components/icons";
import { Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { UserAvatar } from "@/components/user-avatar";
import { useLocale, useT } from "@/i18n/use-t";
import {
  type Label,
  type Member,
  PRIORITIES,
  type Priority,
  STATUSES,
  type Status,
  type Task,
  type UpdateTaskInput,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Markdown } from "./markdown";

const trigger =
  "flex min-h-8 w-full items-center gap-2 px-2 text-left text-[0.8125rem] hover:bg-foreground/5 disabled:opacity-100 disabled:hover:bg-transparent";

/** Local draft that follows the server value until the user is editing. */
function useDraft(value: string) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  return {
    draft,
    setDraft,
    begin: () => {
      editing.current = true;
    },
    end: () => {
      editing.current = false;
    },
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center border-b">
      <span className="label text-muted-foreground px-4 text-[0.625rem]">
        {label}
      </span>
      <div className="min-w-0 py-1 pr-2">{children}</div>
    </div>
  );
}

function PickMenu<T extends string>({
  value,
  options,
  onChange,
  disabled,
  label,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  disabled: boolean;
  label: string;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <Menu>
      <MenuTrigger
        className={trigger}
        disabled={disabled}
        aria-label={`${label}: ${current?.label ?? ""}`}
      >
        {current?.icon}
        <span className="truncate">{current?.label}</span>
      </MenuTrigger>
      <MenuPopup align="start" className="min-w-48">
        <MenuRadioGroup
          value={value}
          onValueChange={(next) => onChange(next as T)}
        >
          {options.map((o) => (
            <MenuRadioItem key={o.value} value={o.value}>
              <span className="flex items-center gap-2">
                {o.icon}
                {o.label}
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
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
  const description = useDraft(task.description);
  const [preview, setPreview] = useState(task.description.length > 0);

  // A keyboard open lands focus in the panel so Esc and Tab work from there
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on open
  useEffect(() => {
    if (instant) root.current?.focus({ preventScroll: true });
  }, [task.id]);

  // Switching tasks keeps the panel mounted; start each one in its natural mode
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the task changes
  useEffect(() => {
    setPreview(task.description.length > 0);
  }, [task.id]);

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
      className="panel bg-background absolute inset-y-0 right-0 z-20 flex w-[min(30rem,100%)] flex-col border-l outline-none"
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
      <header className="flex h-9 shrink-0 items-center justify-between border-b pr-1 pl-4">
        <span className="num text-muted-foreground text-[0.75rem]">
          {task.identifier}
        </span>
        <div className="flex items-center">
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

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="border-b px-4 py-3">
          <textarea
            value={title.draft}
            rows={1}
            readOnly={!canEdit}
            aria-label={t.components.board.panel.title}
            onFocus={title.begin}
            onChange={(e) => title.setDraft(e.target.value.replace(/\n/g, " "))}
            onBlur={() => {
              title.end();
              const next = title.draft.trim();
              if (!next) title.setDraft(task.title);
              else if (next !== task.title) onUpdate({ title: next });
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            className="display [field-sizing:content] w-full resize-none bg-transparent text-xl outline-none"
          />
        </div>

        <Field label={t.components.board.panel.status}>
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
        <Field label={t.components.board.panel.priority}>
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
        <Field label={t.components.board.panel.assignee}>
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
        <Field label={t.components.board.panel.labels}>
          <Menu>
            <MenuTrigger
              className={cn(trigger, "flex-wrap py-1")}
              disabled={!canEdit}
              aria-label={t.components.board.panel.labels}
            >
              {task.labelIds.length === 0 ? (
                <span className="text-muted-foreground">
                  {t.components.board.panel.noLabels}
                </span>
              ) : (
                labels
                  .filter((l) => task.labelIds.includes(l.id))
                  .map((l) => (
                    <span
                      key={l.id}
                      className="label px-1.5 text-[0.625rem] leading-4 shadow-[inset_0_0_0_1px_var(--border)]"
                    >
                      {l.name}
                    </span>
                  ))
              )}
            </MenuTrigger>
            <MenuPopup align="start" className="min-w-48">
              {labels.map((l) => (
                <MenuCheckboxItem
                  key={l.id}
                  checked={task.labelIds.includes(l.id)}
                  closeOnClick={false}
                  onCheckedChange={(checked) =>
                    onUpdate({
                      labelIds: checked
                        ? [...task.labelIds, l.id]
                        : task.labelIds.filter((id) => id !== l.id),
                    })
                  }
                >
                  {l.name}
                </MenuCheckboxItem>
              ))}
            </MenuPopup>
          </Menu>
        </Field>

        <div className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="label text-muted-foreground text-[0.625rem]">
              {t.components.board.panel.description}
            </span>
            {canEdit && (
              <div className="flex">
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
                    className="label text-muted-foreground aria-pressed:bg-foreground/8 aria-pressed:text-foreground h-6 px-2 text-[0.625rem]"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
          {preview || !canEdit ? (
            task.description.trim() ? (
              <Markdown source={task.description} />
            ) : (
              <p className="text-muted-foreground text-[0.8125rem]">
                {t.components.board.panel.nothingToPreview}
              </p>
            )
          ) : (
            <textarea
              value={description.draft}
              rows={6}
              aria-label={t.components.board.panel.description}
              placeholder={t.components.board.panel.descriptionPlaceholder}
              onFocus={description.begin}
              onChange={(e) => description.setDraft(e.target.value)}
              onBlur={() => {
                description.end();
                if (description.draft !== task.description) {
                  onUpdate({ description: description.draft });
                }
              }}
              className="bg-foreground/4 focus-visible:bg-foreground/6 [field-sizing:content] w-full resize-y p-2.5 font-mono text-[0.8125rem] leading-relaxed outline-none"
            />
          )}
        </div>

        <dl className="num text-muted-foreground flex gap-6 border-t px-4 py-3 text-[0.6875rem]">
          <div>
            <dt className="label text-[0.625rem]">
              {t.components.board.panel.created}
            </dt>
            <dd>{date(task.createdAt)}</dd>
          </div>
          <div>
            <dt className="label text-[0.625rem]">
              {t.components.board.panel.updated}
            </dt>
            <dd>{date(task.updatedAt)}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
