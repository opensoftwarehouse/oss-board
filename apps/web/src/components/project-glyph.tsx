import { LABEL_COLORS } from "@/lib/api/types";
import { cn } from "@/lib/utils";

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A project's mark, generated from its key: a mirrored 5×5 dot grid in one of
 * the label hues. Same key, same glyph, on every device, with no upload.
 */
export function ProjectGlyph({
  projectKey,
  className,
}: {
  projectKey: string;
  className?: string;
}) {
  const h = hash(projectKey);
  // skip gray: a project should always carry a hue
  const hue = LABEL_COLORS[1 + (h % (LABEL_COLORS.length - 1))];
  const cells: [number, number][] = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 3; x++)
      if ((h >>> (y * 3 + x + 4)) & 1) {
        cells.push([x, y]);
        if (x < 2) cells.push([4 - x, y]);
      }
  return (
    <svg
      viewBox="0 0 16 16"
      className={cn("size-4 shrink-0 rounded-[4px]", className)}
      style={{ color: `var(--label-${hue})` }}
      aria-hidden
    >
      <rect width="16" height="16" fill="currentColor" opacity="0.18" />
      {cells.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={2.5 + x * 2.2}
          y={2.5 + y * 2.2}
          width="2"
          height="2"
          fill="currentColor"
        />
      ))}
    </svg>
  );
}
