import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A segmented control: a quiet track with the chosen option lifted onto the
 * page, the shape of Write / Preview in the task panel and PT · EN.
 */
export function Segmented<T extends string>({
  legend,
  options,
  value,
  label,
  onChange,
  className,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  label: (option: T) => ReactNode;
  onChange: (option: T) => void;
  className?: string;
}) {
  return (
    <fieldset
      className={cn(
        "bg-foreground/5 inline-flex w-fit flex-wrap items-center gap-0.5 rounded-lg p-0.5",
        className,
      )}
    >
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className="text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground focus-visible:ring-ring flex h-7 items-center gap-1.5 rounded-md px-3 text-[0.8125rem] outline-none focus-visible:ring-2 aria-pressed:shadow-[0_1px_2px_oklch(0_0_0/0.2)]"
        >
          {label(option)}
        </button>
      ))}
    </fieldset>
  );
}
