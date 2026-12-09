import type { CSSProperties } from "react";
import {
  CURSOR_SHAPES,
  CURSOR_SIZES,
  type CursorSkin,
  DEFAULT_SKIN,
  LABEL_COLORS,
} from "@/lib/api/types";

const PIXELS = { s: 12, m: 16, l: 20 } as const;

/**
 * A skin as received from someone else: each part checked against the fixed
 * sets, so a peer cannot inject a colour or size the themes do not draw.
 */
export function safeSkin(raw: unknown): CursorSkin {
  const skin = (raw ?? {}) as Partial<Record<keyof CursorSkin, unknown>>;
  const pick = <T extends string>(
    list: readonly T[],
    value: unknown,
    fallback: T,
  ) => (list.includes(value as T) ? (value as T) : fallback);
  return {
    color: pick(LABEL_COLORS, skin.color, DEFAULT_SKIN.color),
    shape: pick(CURSOR_SHAPES, skin.shape, DEFAULT_SKIN.shape),
    size: pick(CURSOR_SIZES, skin.size, DEFAULT_SKIN.size),
  };
}

/** A cursor drawn in a person's skin; the hot spot is the top-left corner. */
export function CursorGlyph({ skin }: { skin: CursorSkin }) {
  const px = PIXELS[skin.size];
  return (
    <svg
      viewBox="0 0 16 16"
      width={px}
      height={px}
      aria-hidden
      style={{ "--c": `var(--label-${skin.color})` } as CSSProperties}
    >
      {skin.shape === "arrow" && (
        <path
          d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
          fill="var(--c)"
          stroke="var(--background)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {skin.shape === "dot" && (
        <circle
          cx="5"
          cy="5"
          r="4"
          fill="var(--c)"
          stroke="var(--background)"
          strokeWidth="1.2"
        />
      )}
      {skin.shape === "ring" && (
        <circle
          cx="6"
          cy="6"
          r="4.5"
          fill="none"
          stroke="var(--c)"
          strokeWidth="2.4"
        />
      )}
    </svg>
  );
}
