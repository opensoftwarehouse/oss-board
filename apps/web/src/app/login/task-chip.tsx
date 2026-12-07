"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const FIRST = 12;
const CYCLE_MS = 2800;

/**
 * A task card shrunk into the headline (the landing's inline-chip trick).
 * Every cycle an agent cursor taps it and the next task completes: the id
 * blurs over, the check pops. It makes "without the wait" literal. Runs only
 * on screen, on a visible tab, and not at all under reduced motion.
 */
export function TaskChip() {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(FIRST);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let onscreen = true;
    let timer = 0;
    const run = () => {
      clearInterval(timer);
      timer = 0;
      if (onscreen && !document.hidden) {
        timer = window.setInterval(() => setN((v) => v + 1), CYCLE_MS);
      }
    };
    const io = new IntersectionObserver(([e]) => {
      onscreen = e.isIntersecting;
      run();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", run);
    // The first tap waits for the headline to finish rising; then the
    // line's reveal mask opens so the cursor can leave the line box.
    const start = setTimeout(() => {
      el.closest(".hero-line")?.setAttribute("data-open", "");
      setLive(true);
      run();
    }, 1100);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
      io.disconnect();
      document.removeEventListener("visibilitychange", run);
    };
  }, []);

  return (
    <span ref={ref} className="hero-chip" aria-hidden>
      {/* keyed by n: each completion remounts, so the pop replays */}
      <span
        key={`c${n}`}
        className={cn("hero-chip__check", n > FIRST && "check-pop")}
      >
        <Check strokeWidth={3} />
      </span>
      <span
        key={`i${n}`}
        className="hero-chip__id num"
        data-swap={n > FIRST || undefined}
      >
        OSS-{n}
      </span>
      {live && (
        <span
          key={`a${n}`}
          className="hero-chip__agent"
          data-first={n === FIRST || undefined}
        >
          <svg viewBox="0 0 16 16" aria-hidden>
            <path
              d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
              fill="var(--label-orange)"
              stroke="var(--background)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
          <span>Claude · MCP</span>
        </span>
      )}
    </span>
  );
}
