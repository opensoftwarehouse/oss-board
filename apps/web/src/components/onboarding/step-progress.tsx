import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Where the person is in setup: one ruled segment per step, filled once
 * reached. The fill grows with scaleX (transform only), so moving on reads as
 * progress; reduced motion just shows it filled.
 */
export function StepProgress({
  steps,
  current,
  labels,
}: {
  steps: { label: string; icon: LucideIcon }[];
  current: number;
  labels: { label: string; current: string; done: string };
}) {
  return (
    <ol aria-label={labels.label} className="mb-10 grid grid-cols-3 gap-2">
      {steps.map(({ label, icon: Icon }, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li
            key={label}
            aria-current={state === "current" ? "step" : undefined}
            className="flex flex-col gap-2.5"
          >
            <span className="bg-foreground/12 h-0.5 overflow-hidden rounded-full">
              <span
                className={cn(
                  "bg-foreground block h-full origin-left transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none",
                  state === "todo" ? "scale-x-0" : "scale-x-100",
                )}
              />
            </span>
            <span
              className={cn(
                "tag flex items-center gap-1.5",
                state === "todo" ? "text-muted-foreground" : "text-foreground",
              )}
            >
              <Icon aria-hidden className="size-3.5" />
              {label}
              {state !== "todo" && (
                <span className="sr-only">
                  {", "}
                  {state === "done" ? labels.done : labels.current}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
