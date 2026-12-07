import type { CSSProperties } from "react";
import type { Label } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** A label as a tinted chip: its hue at low strength behind ink-mixed text. */
export function LabelTag({
  label,
  className,
}: {
  label: Label;
  className?: string;
}) {
  return (
    <span
      className={cn("tag label-tag rounded-full px-2", className)}
      style={{ "--c": `var(--label-${label.color})` } as CSSProperties}
    >
      {label.name}
    </span>
  );
}
