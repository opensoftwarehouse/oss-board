"use client";

import type { ReactNode } from "react";
import {
  Menu,
  MenuCheckboxItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { useT } from "@/i18n/use-t";
import type { Label } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { LabelTag } from "./label-tag";

// a value is a soft pill that lights on hover, never a table cell
export const trigger =
  "flex min-h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[0.8125rem] hover:bg-foreground/6 data-popup-open:bg-foreground/8 disabled:opacity-100 disabled:hover:bg-transparent";

export function Field({
  label,
  icon,
  children,
}: {
  label: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-1">
      <span className="text-muted-foreground flex items-center gap-2 px-2 text-[0.8125rem] [&_svg]:size-3.5">
        {icon}
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PickMenu<T extends string>({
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

/** Several labels at once; the menu stays open while ticking. */
export function LabelsMenu({
  labels,
  value,
  disabled,
  onChange,
}: {
  labels: Label[];
  value: string[];
  disabled: boolean;
  onChange: (labelIds: string[]) => void;
}) {
  const t = useT();
  return (
    <Menu>
      <MenuTrigger
        className={cn(trigger, "flex-wrap gap-1 py-1")}
        disabled={disabled}
        aria-label={t.components.board.panel.labels}
      >
        {value.length === 0 ? (
          <span className="text-muted-foreground">
            {t.components.board.panel.noLabels}
          </span>
        ) : (
          labels
            .filter((l) => value.includes(l.id))
            .map((l) => <LabelTag key={l.id} label={l} />)
        )}
      </MenuTrigger>
      <MenuPopup align="start" className="min-w-48">
        {labels.map((l) => (
          <MenuCheckboxItem
            key={l.id}
            checked={value.includes(l.id)}
            closeOnClick={false}
            onCheckedChange={(checked) =>
              onChange(
                checked ? [...value, l.id] : value.filter((id) => id !== l.id),
              )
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
      </MenuPopup>
    </Menu>
  );
}
