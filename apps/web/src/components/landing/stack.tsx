"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type Layer = { name: string; note: string };

/**
 * Linear's isometric stack ("From roadmap to release"), made to explain the
 * path a change takes. Scrolling through the section spreads the layers
 * apart and lights them bottom to top, key press first, agents last; each
 * plane carries a small flat sketch of its layer. Hovering a name lights its
 * layer. Under reduced motion the stack rests spread, nothing lit.
 */
export function Stack({ layers }: { layers: Layer[] }) {
  const ref = useRef<HTMLDivElement>(null);
  // the layer lit by scrolling, top first like `layers`; null before any
  const [lit, setLit] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const n = layers.length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--p", "1");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      // 0 when the stack's top is at 85% of the screen, 1 at 25%
      const p = Math.max(
        0,
        Math.min(1, (innerHeight * 0.85 - r.top) / (innerHeight * 0.6)),
      );
      el.style.setProperty("--p", p.toFixed(3));
      const step = Math.min(n - 1, Math.floor(p * n));
      setLit(p > 0.05 ? n - 1 - step : null);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [n]);

  const on = hover ?? lit;

  return (
    <div ref={ref} className="stack">
      <div className="stack__scene" aria-hidden>
        {layers.map((l, i) => (
          <div
            key={l.name}
            className="stack__plane"
            data-on={on === i || undefined}
            style={{ "--z": n - 1 - i } as CSSProperties}
          >
            <Sketch kind={i} />
            <span className="stack__name">{l.name}</span>
          </div>
        ))}
      </div>
      <ol className="stack__labels">
        {layers.map((l, i) => (
          <li
            key={l.name}
            data-on={on === i || undefined}
            style={{ "--row": i } as CSSProperties}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
          >
            <span className="stack__title">
              <span className="num">0{n - i}</span>
              {l.name}
            </span>
            <span className="stack__note">{l.note}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** what each plane carries, top first: agents, realtime, board, keyboard */
function Sketch({ kind }: { kind: number }) {
  if (kind === 0)
    return (
      <div className="sk sk-agents">
        {(["orange", "blue"] as const).map((hue) => (
          <span
            key={hue}
            className="sk-agents__cursor"
            style={{ "--c": `var(--label-${hue})` } as CSSProperties}
          >
            <svg viewBox="0 0 16 16" aria-hidden>
              <path
                d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
                fill="var(--c)"
                stroke="var(--background)"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
            <span className="sk-agents__tag">
              {hue === "orange" ? "Claude" : "Codex"}
            </span>
          </span>
        ))}
      </div>
    );
  if (kind === 1)
    return (
      <div className="sk sk-sync">
        <i />
        <i />
        <i />
        <b />
      </div>
    );
  if (kind === 2)
    return (
      <div className="sk sk-board">
        {[3, 2, 1].map((cards, c) => (
          <div key={cards} className="sk-board__col">
            {Array.from({ length: cards }, (_, k) => (
              <i
                // biome-ignore lint/suspicious/noArrayIndexKey: static sketch
                key={k}
                className={cn(c === 1 && k === 0 && "is-moving")}
              />
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div className="sk sk-keys">
      {["C", "⌘K", "J"].map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </div>
  );
}
