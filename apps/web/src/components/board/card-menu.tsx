"use client";

import {
  CircleDashed,
  Copy,
  Link2,
  PanelRightOpen,
  SignalHigh,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { PriorityIcon, StatusIcon } from "@/components/icons";
import {
  ContextMenu,
  ContextMenuPopup,
  ContextMenuTrigger,
  MenuCheckboxItem,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
} from "@/components/ui/menu";
import { toastManager } from "@/components/ui/toast";
import { UserAvatar } from "@/components/user-avatar";
import { useT } from "@/i18n/use-t";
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

/**
 * Right-click (or long-press, or Shift+F10 on a focused card) for the
 * things people do to a card without opening it. Every item is also in the
 * panel and on the keyboard, so nothing lives only here.
 */
export function CardMenu({
  task,
  labels,
  members,
  canEdit,
  children,
  onOpen,
  onUpdate,
  onDelete,
}: {
  task: Task;
  labels: Label[];
  members: Member[];
  canEdit: boolean;
  children: ReactNode;
  onOpen: () => void;
  onUpdate: (patch: UpdateTaskInput) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const M = t.components.board.cardMenu;
  const P = t.components.board.panel;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toastManager.add({ title: M.copied });
    } catch {
      toastManager.add({ type: "error", title: M.copyFailed });
    }
  };
  const link = () => {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("task", task.identifier);
    return url.toString();
  };

  return (
    <ContextMenu>
      {/* a wrapper that adds no box: the card stays the column's flex child */}
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <ContextMenuPopup aria-label={M.label({ id: task.identifier })}>
        <MenuItem onClick={onOpen}>
          <PanelRightOpen />
          {M.open}
          <MenuShortcut>↵</MenuShortcut>
        </MenuItem>
        {canEdit && (
          <>
            <MenuSeparator />
            <MenuSub>
              <MenuSubTrigger>
                <CircleDashed />
                {P.status}
              </MenuSubTrigger>
              <MenuSubPopup>
                <MenuRadioGroup
                  value={task.status}
                  onValueChange={(status) =>
                    onUpdate({ status: status as Status })
                  }
                >
                  {STATUSES.map((s, i) => (
                    <MenuRadioItem key={s} value={s}>
                      <span className="flex flex-1 items-center gap-2">
                        <StatusIcon status={s} />
                        {t.components.status[s]}
                        <MenuShortcut>{i + 1}</MenuShortcut>
                      </span>
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuSubPopup>
            </MenuSub>
            <MenuSub>
              <MenuSubTrigger>
                <SignalHigh />
                {P.priority}
              </MenuSubTrigger>
              <MenuSubPopup>
                <MenuRadioGroup
                  value={task.priority}
                  onValueChange={(priority) =>
                    onUpdate({ priority: priority as Priority })
                  }
                >
                  {PRIORITIES.map((p) => (
                    <MenuRadioItem key={p} value={p}>
                      <span className="flex items-center gap-2">
                        <PriorityIcon priority={p} />
                        {t.components.priority[p]}
                      </span>
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuSubPopup>
            </MenuSub>
            <MenuSub>
              <MenuSubTrigger>
                <UserRound />
                {P.assignee}
              </MenuSubTrigger>
              <MenuSubPopup>
                <MenuRadioGroup
                  value={task.assigneeId ?? "none"}
                  onValueChange={(id) =>
                    onUpdate({ assigneeId: id === "none" ? null : String(id) })
                  }
                >
                  <MenuRadioItem value="none">
                    {t.components.unassigned}
                  </MenuRadioItem>
                  {members.map((m) => (
                    <MenuRadioItem key={m.userId} value={m.userId}>
                      <span className="flex items-center gap-2">
                        <UserAvatar user={m.user} className="size-4" />
                        {m.user.name}
                      </span>
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuSubPopup>
            </MenuSub>
            {labels.length > 0 && (
              <MenuSub>
                <MenuSubTrigger>
                  <Tag />
                  {P.labels}
                </MenuSubTrigger>
                <MenuSubPopup>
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
                      <span
                        className="size-2 rounded-full"
                        style={{ background: `var(--label-${l.color})` }}
                        aria-hidden
                      />
                      {l.name}
                    </MenuCheckboxItem>
                  ))}
                </MenuSubPopup>
              </MenuSub>
            )}
          </>
        )}
        <MenuSeparator />
        <MenuItem onClick={() => copy(task.identifier)}>
          <Copy />
          {M.copyId}
        </MenuItem>
        <MenuItem onClick={() => copy(link())}>
          <Link2 />
          {M.copyLink}
        </MenuItem>
        {canEdit && (
          <>
            <MenuSeparator />
            <MenuItem variant="destructive" onClick={onDelete}>
              <Trash2 />
              {P.delete}
            </MenuItem>
          </>
        )}
      </ContextMenuPopup>
    </ContextMenu>
  );
}
