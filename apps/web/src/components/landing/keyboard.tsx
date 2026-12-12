"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];

/**
 * Linear's keyboard card, live: a keycap lights when the visitor presses it
 * (outside a text field), and while nobody types the board's own shortcuts
 * play on their own. The pill row names what each lit key does in the app.
 */
export function KeyboardFigure({
  shortcuts,
}: {
  shortcuts: { key: string; name: string }[];
}) {
  const [lit, setLit] = useState<string | null>(null);
  const [typed, setTyped] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, [contenteditable]")) return;
      const mod = e.metaKey || e.ctrlKey;
      // ⌘K / Ctrl+K would focus the browser's search bar instead
      if (mod && e.key.toLowerCase() === "k") e.preventDefault();
      const k = mod ? "⌘" : e.key.toUpperCase();
      setTyped(true);
      setLit(k);
    };
    const up = () => setLit(null);
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    return () => {
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    if (typed || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    const id = setInterval(() => {
      setLit(shortcuts[i % shortcuts.length].key);
      i++;
    }, 1400);
    return () => clearInterval(id);
  }, [typed, shortcuts]);

  const active = shortcuts.find((s) => s.key === (lit === "⌘" ? "⌘K" : lit));
  // the auto-play names "⌘K": light both caps
  const caps = lit === "⌘K" ? ["⌘", "K"] : [lit];

  return (
    <div className="kb">
      <div className="kb__board" aria-hidden>
        {ROWS.map((row, r) => (
          <div key={row[0]} className="kb__row" style={{ paddingLeft: r * 22 }}>
            {r === 2 && (
              <span
                className={cn(
                  "kb__key kb__key--wide",
                  caps.includes("⌘") && "is-lit",
                )}
              >
                ⌘
              </span>
            )}
            {row.map((k) => (
              <span
                key={k}
                className={cn("kb__key", caps.includes(k) && "is-lit")}
              >
                {k}
              </span>
            ))}
          </div>
        ))}
      </div>
      <ul className="kb__pills">
        {shortcuts.map((s) => (
          <li key={s.key} className={cn(active?.key === s.key && "is-lit")}>
            <kbd>{s.key}</kbd>
            {s.name}
          </li>
        ))}
      </ul>
    </div>
  );
}
