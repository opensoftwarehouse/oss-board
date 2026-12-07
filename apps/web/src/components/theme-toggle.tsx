"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { type MouseEvent, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import type t from "@/components/t";
import { Button } from "@/components/ui/button";

type Labels = typeof t.theme;

// The new theme grows from the button as a blurred circle (globals.css), so
// the swap reads as coming from the control rather than from nowhere.
export function ThemeToggle({
  labels,
  className,
}: {
  labels: { [K in keyof Labels]: string };
  className?: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";

  const toggle = (e: MouseEvent<HTMLButtonElement>) => {
    const next = dark ? "light" : "dark";
    const html = document.documentElement;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !document.startViewTransition) return setTheme(next);

    const box = e.currentTarget.getBoundingClientRect();
    html.style.setProperty(
      "--reveal-origin",
      `${box.left + box.width / 2}px ${box.top + box.height / 2}px`,
    );
    html.dataset.reveal = "";
    // next-themes swaps the class in an effect, which a sync render runs
    // before returning, so the transition snapshots the new theme.
    const transition = document.startViewTransition(() =>
      flushSync(() => setTheme(next)),
    );
    transition.finished.finally(() => delete html.dataset.reveal);
  };

  // The kit's ghost icon button, like every other icon control
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? labels.toLight : labels.toDark}
      className={className}
    >
      {mounted ? (
        dark ? (
          <Sun aria-hidden />
        ) : (
          <Moon aria-hidden />
        )
      ) : (
        <span className="size-4" aria-hidden />
      )}
    </Button>
  );
}
