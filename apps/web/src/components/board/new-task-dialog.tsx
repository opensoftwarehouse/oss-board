"use client";

import { CircleDashed, SignalHigh, Tag, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { PriorityIcon, StatusIcon } from "@/components/icons";
import { Landscape } from "@/components/scene/landscape";
import { pickLandscape } from "@/components/scene/landscapes";
import { Button } from "@/components/ui/button";
import { Dialog, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { UserAvatar } from "@/components/user-avatar";
import { useT } from "@/i18n/use-t";
import {
  type CreateTaskInput,
  type Label,
  type Member,
  PRIORITIES,
  type Priority,
  type Project,
  STATUSES,
  type Status,
} from "@/lib/api/types";
import {
  LocalThumb,
  ThumbRow,
  useImageDrop,
  useImageFiles,
} from "./attachments";
import { Field, LabelsMenu, PickMenu } from "./task-fields";

type Draft = {
  title: string;
  description: string;
  priority: Priority;
  assigneeId: string | null;
  labelIds: string[];
  files: File[];
};

const blank: Draft = {
  title: "",
  description: "",
  priority: "none",
  assigneeId: null,
  labelIds: [],
  files: [],
};

/**
 * Creating a task, as a dialog like the panel it opens into. Closing keeps the
 * draft until it is created or discarded; images stay on this device until the
 * task exists, then upload (ADR 0024).
 */
export function NewTaskDialog({
  project,
  labels,
  members,
  status,
  onStatus,
  onClose,
  onCreate,
}: {
  project: Project;
  labels: Label[];
  members: Member[];
  /** The column it lands in; null while closed */
  status: Status | null;
  onStatus: (status: Status) => void;
  onClose: () => void;
  onCreate: (input: CreateTaskInput, files: File[]) => void;
}) {
  const t = useT();
  const N = t.components.board.newTask;
  const P = t.components.board.panel;
  const [draft, setDraft] = useState<Draft>(blank);
  const [more, setMore] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const check = useImageFiles();
  const drop = useImageDrop((files) => {
    const { ok, errors } = check(files);
    setRejected(errors);
    if (ok.length) setDraft((d) => ({ ...d, files: [...d.files, ...ok] }));
  });

  const edit = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const dirty =
    draft.title.trim() !== "" ||
    draft.description.trim() !== "" ||
    draft.files.length > 0;
  const cover = pickLandscape(`new:${project.id}`);
  const landing = status ?? "backlog";

  const submit = () => {
    const title = draft.title.trim();
    if (!title) return titleRef.current?.focus();
    onCreate(
      {
        title,
        status: landing,
        priority: draft.priority,
        assigneeId: draft.assigneeId,
        labelIds: draft.labelIds,
        ...(draft.description.trim() && { description: draft.description }),
      },
      draft.files,
    );
    setRejected([]);
    if (more) {
      // the next task usually shares its fields; only the words change
      edit({ title: "", description: "", files: [] });
      titleRef.current?.focus();
    } else {
      setDraft(blank);
      onClose();
    }
  };

  return (
    <Dialog open={status !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogPopup
        className="max-w-xl overflow-hidden"
        showCloseButton={false}
        initialFocus={titleRef}
        data-testid="new-task"
        {...drop.region}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
      >
        <div className="task-cover">
          <Landscape
            name={cover.name}
            seed={cover.seed}
            cell={2}
            className="task-cover__scene"
          />
          <header className="relative flex items-center justify-between p-2">
            <DialogTitle className="task-cover__glass flex items-center gap-1.5 px-2 text-[0.75rem] font-normal">
              <span className="num text-muted-foreground">{project.key}</span>
              <span className="text-muted-foreground" aria-hidden>
                /
              </span>
              {N.title}
            </DialogTitle>
            <Button
              variant="ghost"
              size="sm"
              className="task-cover__glass"
              onClick={onClose}
              title={N.close}
            >
              {N.closeShort}
              <Kbd>Esc</Kbd>
            </Button>
          </header>
          <span className="task-cover__caption" aria-hidden>
            {N.lands({ status: t.components.status[landing] })}
          </span>
        </div>

        <div className="min-h-0 overflow-y-auto px-3 pb-3">
          <div className="px-2 pt-1 pb-4">
            <textarea
              ref={titleRef}
              value={draft.title}
              rows={1}
              placeholder={t.components.board.composer.placeholder}
              aria-label={P.title}
              onChange={(e) =>
                edit({ title: e.target.value.replace(/\n/g, " ") })
              }
              onKeyDown={(e) => {
                // the title is one line: Enter creates, as the old composer did
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              className="display placeholder:text-muted-foreground/70 [field-sizing:content] w-full resize-none bg-transparent text-2xl outline-none"
            />
          </div>

          <section
            aria-label={P.properties}
            className="bg-foreground/[0.03] grid gap-0.5 rounded-xl p-1 shadow-[inset_0_0_0_1px_var(--border)] sm:grid-cols-2"
          >
            <Field label={P.status} icon={<CircleDashed />}>
              <PickMenu<Status>
                value={landing}
                label={P.status}
                disabled={false}
                onChange={onStatus}
                options={STATUSES.map((s) => ({
                  value: s,
                  label: t.components.status[s],
                  icon: <StatusIcon status={s} />,
                }))}
              />
            </Field>
            <Field label={P.priority} icon={<SignalHigh />}>
              <PickMenu<Priority>
                value={draft.priority}
                label={P.priority}
                disabled={false}
                onChange={(priority) => edit({ priority })}
                options={PRIORITIES.map((p) => ({
                  value: p,
                  label: t.components.priority[p],
                  icon: <PriorityIcon priority={p} />,
                }))}
              />
            </Field>
            <Field label={P.assignee} icon={<UserRound />}>
              <PickMenu<string>
                value={draft.assigneeId ?? "none"}
                label={P.assignee}
                disabled={false}
                onChange={(id) =>
                  edit({ assigneeId: id === "none" ? null : id })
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
            <Field label={P.labels} icon={<Tag />}>
              <LabelsMenu
                labels={labels}
                value={draft.labelIds}
                disabled={false}
                onChange={(labelIds) => edit({ labelIds })}
              />
            </Field>
          </section>

          <div className="flex flex-col gap-3 px-2 pt-5">
            <textarea
              value={draft.description}
              rows={3}
              aria-label={P.description}
              placeholder={N.descriptionPlaceholder}
              onChange={(e) => edit({ description: e.target.value })}
              className="bg-foreground/[0.03] focus-visible:bg-foreground/5 [field-sizing:content] min-h-20 w-full resize-y rounded-xl p-3 font-mono text-[0.8125rem] leading-relaxed shadow-[inset_0_0_0_1px_var(--border)] outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--ring)]"
            />
            <ThumbRow
              over={drop.over}
              onAdd={drop.pick}
              hint={
                <>
                  {t.components.board.attachments.hint}
                  <Kbd>⌘V</Kbd>
                </>
              }
            >
              {draft.files.map((file, i) => (
                <LocalThumb
                  // a file has no id; its place in the list is stable until removed
                  // biome-ignore lint/suspicious/noArrayIndexKey: see above
                  key={`${file.name}-${i}`}
                  file={file}
                  onRemove={() =>
                    edit({ files: draft.files.filter((_, j) => j !== i) })
                  }
                />
              ))}
            </ThumbRow>
            {drop.input}
            {rejected.length > 0 && (
              <ul role="alert" className="text-destructive-foreground text-xs">
                {rejected.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
            {draft.files.length > 0 && (
              <p className="text-muted-foreground text-xs">{N.imagesAfter}</p>
            )}
          </div>
        </div>

        <footer className="flex items-center gap-2 border-t px-5 py-3">
          <label className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]">
            <input
              type="checkbox"
              role="switch"
              aria-checked={more}
              checked={more}
              onChange={(e) => setMore(e.target.checked)}
              className="accent-(--foreground)"
            />
            {N.createMore}
          </label>
          <span className="flex-1" />
          {dirty && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(blank);
                setRejected([]);
                titleRef.current?.focus();
              }}
            >
              {N.discard}
            </Button>
          )}
          <Button type="button" size="sm" onClick={submit}>
            {N.create}
            <Kbd className="bg-primary-foreground/15 text-primary-foreground">
              ⌘↵
            </Kbd>
          </Button>
        </footer>
      </DialogPopup>
    </Dialog>
  );
}
