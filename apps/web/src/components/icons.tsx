import type { Priority, Status } from "@/lib/api/types";
import { cn } from "@/lib/utils";

/** Status as a ring that fills as work advances, in its own hue: yellow in
 *  flight, blue in review, green done. */
export function StatusIcon({
  status,
  className,
}: {
  status: Status;
  className?: string;
}) {
  const c = 7; // centre of a 14 box
  return (
    <svg
      viewBox="0 0 14 14"
      className={cn("size-3.5 shrink-0", className)}
      fill="none"
      aria-hidden
    >
      {status === "backlog" && (
        <circle
          cx={c}
          cy={c}
          r="5.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2 2.2"
        />
      )}
      {status === "todo" && (
        <circle cx={c} cy={c} r="5.5" stroke="currentColor" strokeWidth="1.5" />
      )}
      {status === "in_progress" && (
        <>
          <circle
            cx={c}
            cy={c}
            r="5.5"
            stroke="var(--status-progress)"
            strokeWidth="1.5"
          />
          <path d="M7 3.5a3.5 3.5 0 0 1 0 7z" fill="var(--status-progress)" />
        </>
      )}
      {status === "review" && (
        <>
          <circle
            cx={c}
            cy={c}
            r="5.5"
            stroke="var(--status-review)"
            strokeWidth="1.5"
          />
          <path
            d="M7 3.5a3.5 3.5 0 1 1-3.5 3.5H7z"
            fill="var(--status-review)"
          />
        </>
      )}
      {status === "done" && (
        <>
          <circle cx={c} cy={c} r="6.25" fill="var(--status-done)" />
          <path
            d="m4.4 7.2 1.8 1.8 3.4-3.6"
            stroke="var(--background)"
            strokeWidth="1.5"
            strokeLinecap="square"
          />
        </>
      )}
    </svg>
  );
}

/** Priority as three bars; urgent is a red block. */
export function PriorityIcon({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  if (priority === "urgent") {
    return (
      <svg
        viewBox="0 0 14 14"
        className={cn("size-3.5 shrink-0", className)}
        aria-hidden
      >
        <rect
          x="1"
          y="1"
          width="12"
          height="12"
          rx="3"
          fill="var(--label-red)"
        />
        <path
          d="M7 3.6v4.1M7 9.4v1"
          stroke="var(--background)"
          strokeWidth="1.6"
        />
      </svg>
    );
  }
  const filled = { none: 0, low: 1, medium: 2, high: 3 }[priority];
  return (
    <svg
      viewBox="0 0 14 14"
      className={cn("size-3.5 shrink-0", className)}
      aria-hidden
    >
      {priority === "none" ? (
        <path
          d="M2 7h2.5M5.75 7h2.5M9.5 7H12"
          stroke="currentColor"
          strokeWidth="1.5"
          opacity=".55"
        />
      ) : (
        [0, 1, 2].map((i) => (
          <rect
            key={i}
            x={1.5 + i * 4.2}
            y={9 - i * 3}
            width="2.6"
            height={3 + i * 3}
            fill="currentColor"
            opacity={i < filled ? 1 : 0.28}
          />
        ))
      )}
    </svg>
  );
}
