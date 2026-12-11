"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type Step = {
  key: string;
  kicker: string;
  title: string;
  body: string;
  visual: ReactNode;
};

/**
 * Three steps down the left, one stage pinned on the right that swaps its
 * visual as each step crosses the middle of the screen. Below `lg` the stage
 * does not pin: each step carries its own visual.
 */
export function Story({ steps }: { steps: Step[] }) {
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting)
            setActive(Number((e.target as HTMLElement).dataset.i));
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    for (const el of items.current) if (el) io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-16">
      <ol>
        {steps.map((s, i) => (
          <li
            key={s.key}
            ref={(el) => {
              items.current[i] = el;
            }}
            data-i={i}
            className="flex flex-col justify-center py-10 lg:min-h-[78vh]"
          >
            <span
              className={cn(
                "num mb-4 text-sm transition-colors duration-300",
                i === active ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {String(i + 1).padStart(2, "0")} · {s.kicker}
            </span>
            <h3 className="display text-[clamp(1.75rem,1rem+2.4vw,3rem)] text-balance">
              {s.title}
            </h3>
            <p className="text-muted-foreground mt-4 max-w-[46ch] text-pretty md:text-lg">
              {s.body}
            </p>
            <div
              aria-hidden
              className="landing-stage mt-8 h-[22rem] overflow-hidden rounded-[28px] border lg:hidden"
            >
              {s.visual}
            </div>
          </li>
        ))}
      </ol>
      <div aria-hidden className="hidden lg:block">
        <div className="landing-stage sticky top-28 h-[34rem] overflow-hidden rounded-[32px] border">
          {steps.map((s, i) => (
            <div
              key={s.key}
              className={cn(
                "absolute inset-0 transition-[opacity,transform] duration-300 ease-out",
                i === active
                  ? "opacity-100"
                  : "pointer-events-none translate-y-2 opacity-0",
              )}
            >
              {s.visual}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
