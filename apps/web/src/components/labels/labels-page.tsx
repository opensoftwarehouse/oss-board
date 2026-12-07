"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { LabelTag } from "@/components/board/label-tag";
import { SettingsHeader } from "@/components/settings/settings-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/use-t";
import {
  isPending,
  useCreateLabel,
  useLabels,
  useMe,
  useMembers,
  useUpdateLabel,
  useWorkspaces,
} from "@/lib/api/hooks";
import { can } from "@/lib/api/permissions";
import { LABEL_COLORS, type LabelColor } from "@/lib/api/types";

function Swatch({ color }: { color: LabelColor }) {
  return (
    <span
      className="size-3 shrink-0 rounded-full"
      style={{ background: `var(--label-${color})` }}
      aria-hidden
    />
  );
}

/** Picks one of the named hues; the trigger is the current swatch. */
function ColourMenu({
  value,
  label,
  disabled,
  onChange,
}: {
  value: LabelColor;
  label: string;
  disabled?: boolean;
  onChange: (color: LabelColor) => void;
}) {
  const t = useT();
  return (
    <Menu>
      <MenuTrigger
        disabled={disabled}
        aria-label={`${label}: ${t.components.labels.colours[value]}`}
        className="hover:bg-foreground/5 grid size-8 shrink-0 place-items-center rounded-lg shadow-[inset_0_0_0_1px_var(--border)] disabled:shadow-none disabled:hover:bg-transparent"
      >
        <Swatch color={value} />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={value}
          onValueChange={(c) => onChange(c as LabelColor)}
        >
          {LABEL_COLORS.map((c) => (
            <MenuRadioItem key={c} value={c}>
              <span className="flex items-center gap-2">
                <Swatch color={c} />
                {t.components.labels.colours[c]}
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

export function LabelsPage({ workspaceSlug }: { workspaceSlug: string }) {
  const t = useT();
  const L = t.components.labels;
  const workspace = useWorkspaces().data?.find((w) => w.slug === workspaceSlug);
  const workspaceId = workspace?.id ?? "";
  const labels = useLabels(workspace?.id);
  const members = useMembers(workspace?.id);
  const me = useMe();
  const create = useCreateLabel(workspaceId);
  const update = useUpdateLabel(workspaceId);

  const myRole = members.data?.find((m) => m.userId === me.data?.id)?.role;
  const canEdit = !!myRole && can.editTasks(myRole);

  const [name, setName] = useState("");
  // a new label takes the first hue no label uses yet
  const used = new Set(labels.data?.map((l) => l.color));
  const [picked, setPicked] = useState<LabelColor | null>(null);
  const colour =
    picked ?? LABEL_COLORS.find((c) => c !== "gray" && !used.has(c)) ?? "blue";

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    create.mutate({ name: trimmed, color: colour });
    setName("");
    setPicked(null);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl">
        <SettingsHeader title={L.title} lead={L.lead} />

        {canEdit ? (
          <form
            className="flex items-center gap-2 border-b px-4 py-4 sm:px-8"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <ColourMenu
              value={colour}
              label={L.newColour}
              onChange={setPicked}
            />
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={L.name}
              aria-label={L.name}
              className="max-w-xs"
            />
            <Button type="submit" disabled={!name.trim()}>
              <Plus />
              {L.create}
            </Button>
          </form>
        ) : (
          myRole && (
            <p className="text-muted-foreground border-b px-4 py-4 text-[0.8125rem] sm:px-8">
              {L.readOnly}
            </p>
          )
        )}

        <ul className="divide-y" data-testid="labels">
          {labels.isPending ? (
            [0, 1, 2].map((i) => (
              <li key={i} className="px-4 py-3 sm:px-8">
                <Skeleton className="h-5 w-48" />
              </li>
            ))
          ) : labels.data?.length === 0 ? (
            <li className="text-muted-foreground px-4 py-6 sm:px-8">
              {L.empty}
            </li>
          ) : (
            labels.data?.map((label) => (
              <li
                key={label.id}
                className="flex items-center gap-3 px-4 py-2.5 sm:px-8"
                data-testid={`label-${label.name}`}
              >
                <ColourMenu
                  value={label.color}
                  label={L.colour({ name: label.name })}
                  // a label still being created has no server id yet
                  disabled={!canEdit || isPending(label)}
                  onChange={(color) =>
                    update.mutate({ id: label.id, patch: { color } })
                  }
                />
                <Input
                  // keyed by name so a rename from another tab resets it
                  key={label.name}
                  defaultValue={label.name}
                  disabled={!canEdit || isPending(label)}
                  aria-label={L.rename({ name: label.name })}
                  // reads as text until hovered or focused
                  className="hover:border-input has-focus-visible:border-ring max-w-xs border-transparent bg-transparent shadow-none has-disabled:opacity-100 dark:bg-transparent"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") {
                      e.currentTarget.value = label.name;
                      e.currentTarget.blur();
                    }
                  }}
                  onBlur={(e) => {
                    const next = e.currentTarget.value.trim();
                    if (!next) e.currentTarget.value = label.name;
                    else if (next !== label.name)
                      update.mutate({ id: label.id, patch: { name: next } });
                  }}
                />
                <span className="flex-1" />
                <LabelTag label={label} />
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
