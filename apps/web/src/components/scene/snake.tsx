import { BODY, HEAD_PATH, NECK } from "@/components/logo";
import { cn } from "@/lib/utils";

/** the "o" alone, cropped tight: x, y, w, h in logo units */
export const SNAKE_VIEW = { x: 24, y: 47, w: 172, h: 174 };
/** the head's eye, in head space */
export const EYE = { x: 25, y: -7, r: 8.5 };
export const HEAD_TURN = 345;

/** The snake: body coil, head and a signal-yellow eye, as crisp SVG. */
export function Snake({
  className,
  label,
}: {
  className?: string;
  /** names the image for assistive tech; omit when decorative */
  label?: string;
}) {
  const { x, y, w, h } = SNAKE_VIEW;
  return (
    <svg
      viewBox={`${x} ${y} ${w} ${h}`}
      className={cn("snake", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={BODY} fill="currentColor" />
      <g transform={`translate(${NECK}) rotate(${HEAD_TURN})`}>
        <path d={HEAD_PATH} fill="currentColor" />
        <circle
          cx={EYE.x}
          cy={EYE.y}
          r={EYE.r}
          fill="var(--background, #111)"
        />
        <circle cx={EYE.x} cy={EYE.y} r={EYE.r - 2.5} fill="var(--brand)" />
      </g>
    </svg>
  );
}
