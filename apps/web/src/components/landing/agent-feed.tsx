"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useLive } from "./use-live";

type Item = { who: "Claude" | "Codex"; what: string };

const HUE = { Claude: "orange", Codex: "blue" } as const;

/**
 * An activity list as the board would show it: who did what, through MCP,
 * newest on top. Every few seconds the oldest line comes back as the newest,
 * so the list reads as live without anything else moving. Still under
 * reduced motion, and paused while off screen.
 */
export function AgentFeed({
  title,
  now,
  items,
}: {
  title: string;
  now: string;
  items: Item[];
}) {
  const [head, setHead] = useState(0);
  const ref = useRef<HTMLElement>(null);
  const live = useLive(ref);

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setHead((h) => h + 1), 3200);
    return () => clearInterval(id);
  }, [live]);

  // newest first: the line at `head` is the one that just happened; each
  // line is keyed by when it happened, so only the new one animates in
  const shown = items.map((_, k) => ({
    at: head - k,
    it: items[(head - k + items.length * 1000) % items.length],
  }));

  return (
    <aside ref={ref} className="feed">
      <header className="feed__head">
        <span className="hero-note__live">
          <i aria-hidden />
          {title}
        </span>
        <span className="num">MCP</span>
      </header>
      <ol>
        {shown.map(({ at, it }, k) => (
          <li
            key={at}
            className="feed__row"
            style={{ "--c": `var(--label-${HUE[it.who]})` } as CSSProperties}
          >
            <span className="feed__dot" aria-hidden />
            <span className="feed__text">
              <b>{it.who}</b> {it.what}
            </span>
            <span className="feed__time num">
              {k === 0 ? now : `${k * 3}s`}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
