"use client";

import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";

/** A menu of fixed options, styled like the role menu next to it. */
export function LimitMenu<T extends number | null>({
  label,
  value,
  options,
  optionLabel,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  optionLabel: (option: T) => string;
  onChange: (next: T) => void;
}) {
  // Radio values are strings; null travels as "none"
  const key = (option: T) => String(option ?? "none");
  return (
    <Menu>
      <MenuTrigger
        className="hover:bg-foreground/5 flex h-9 items-center rounded-lg px-3 text-[0.8125rem] font-medium shadow-[inset_0_0_0_1px_var(--border)]"
        aria-label={`${label}: ${optionLabel(value)}`}
      >
        {optionLabel(value)}
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={key(value)}
          onValueChange={(next) =>
            onChange(options.find((o) => key(o) === next) as T)
          }
        >
          {options.map((option) => (
            <MenuRadioItem key={key(option)} value={key(option)}>
              {optionLabel(option)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}
