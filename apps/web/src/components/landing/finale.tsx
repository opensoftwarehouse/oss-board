"use client";

import { type ReactNode, useId, useRef } from "react";
import { BODY, HEAD_PATH, NECK, S } from "@/components/logo";

/**
 * The page's ending (Bruinar's): the call to action in a wide panel, the
 * footer in one row, then the wordmark set huge in the brand's dot grain,
 * fading out at the page's foot. Nothing plays on its own: under a mouse
 * the dots near the pointer light up, as if the pointer were a lamp.
 */
export function Finale({
  children,
  footer,
}: {
  /** the call to action, set in the panel */
  children: ReactNode;
  /** the footer's row */
  footer: ReactNode;
}) {
  const lamp = useRef<HTMLDivElement>(null);

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !lamp.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    lamp.current.style.setProperty("--mx", `${e.clientX - r.left}px`);
    lamp.current.style.setProperty("--my", `${e.clientY - r.top}px`);
    lamp.current.dataset.on = "";
  };
  const leave = () => {
    if (lamp.current) delete lamp.current.dataset.on;
  };

  return (
    <footer className="finale">
      <div className="finale__cta">{children}</div>
      <div className="finale__foot">{footer}</div>
      <div
        className="finale__mark"
        aria-hidden
        onPointerMove={move}
        onPointerLeave={leave}
      >
        <DotMark tone="dim" />
        <div ref={lamp} className="finale__lamp">
          <DotMark tone="lit" />
        </div>
      </div>
    </footer>
  );
}

/** the logo's shapes (components/logo.tsx), painted with a dot pattern */
function DotMark({ tone }: { tone: "dim" | "lit" }) {
  const id = useId().replace(/[^\w-]/g, "");
  return (
    <svg
      viewBox="18 40 476 192"
      className="finale__svg"
      data-tone={tone}
      aria-hidden
    >
      <defs>
        <pattern
          id={`${id}d`}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="2.5" cy="2.5" r="1.45" fill="currentColor" />
        </pattern>
        {/* the mark as a stencil, so one dot grid runs through every part */}
        <mask id={`${id}m`} maskUnits="userSpaceOnUse">
          <path d={BODY} fill="white" />
          <g transform={`translate(${NECK}) rotate(345)`}>
            <path d={HEAD_PATH} fill="white" />
            <circle cx="26" cy="-9" r="5.5" fill="black" />
          </g>
          {[undefined, "translate(146 0)"].map((tf) => (
            <path
              key={tf ?? "s1"}
              d={S}
              transform={tf}
              fill="none"
              stroke="white"
              strokeWidth={32}
              strokeLinecap="round"
            />
          ))}
        </mask>
      </defs>
      <rect
        x="18"
        y="40"
        width="476"
        height="192"
        fill={`url(#${id}d)`}
        mask={`url(#${id}m)`}
      />
    </svg>
  );
}
