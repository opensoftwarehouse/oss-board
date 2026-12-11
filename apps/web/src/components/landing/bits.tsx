import type { CSSProperties, ReactNode } from "react";

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="num bg-foreground/8 text-foreground inline-grid min-w-6 place-items-center rounded-md border px-1.5 py-0.5 text-[0.6875rem]">
    {children}
  </kbd>
);

/** A label hue as a CSS variable: the app's label lightness and chroma at a hue angle. */
export const hue = (h: number): CSSProperties =>
  ({ "--c": `oklch(var(--label-l) var(--label-ch) ${h})` }) as CSSProperties;

/** A pointer with its name, in the shapes people can pick (ADR 0023). */
export function Cursor({
  name,
  h,
  shape,
}: {
  name: string;
  h: number;
  shape: "arrow" | "dot" | "ring";
}) {
  return (
    <span className="inline-flex items-center gap-1.5" style={hue(h)}>
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
        {shape === "arrow" && (
          <path
            d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
            fill="var(--c)"
            stroke="var(--background)"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        )}
        {shape === "dot" && (
          <circle
            cx="6"
            cy="6"
            r="4.5"
            fill="var(--c)"
            stroke="var(--background)"
            strokeWidth="1.2"
          />
        )}
        {shape === "ring" && (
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
      <span
        className="rounded-full px-2 py-0.5 text-xs font-medium"
        style={{
          background: "color-mix(in oklab, var(--c) 22%, transparent)",
          color: "color-mix(in oklab, var(--c) 70%, var(--foreground))",
        }}
      >
        {name}
      </span>
    </span>
  );
}
