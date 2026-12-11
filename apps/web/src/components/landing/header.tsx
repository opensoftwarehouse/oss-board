"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { type ComponentProps, useEffect, useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import type { Locale } from "@/i18n/generated";
import { cn } from "@/lib/utils";

type Labels = {
  label: string;
  home: string;
  signIn: string;
  demo: string;
  menuOpen: string;
  menuClose: string;
  links: { id: string; label: string }[];
};

/**
 * The floating pill. The sign-in link and the demo button wait for the first
 * screen to scroll away: until then the hero owns the one primary action.
 */
export function LandingHeader({
  locale,
  labels,
  language,
  theme,
  demoHref,
}: {
  locale: Locale;
  labels: Labels;
  language: ComponentProps<typeof LocaleToggle>["labels"];
  theme: ComponentProps<typeof ThemeToggle>["labels"];
  demoHref: string;
}) {
  const [far, setFar] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setFar(scrollY > innerHeight * 0.45);
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 px-3">
      <div
        className={cn(
          "bg-background/70 pointer-events-auto mx-auto flex h-14 max-w-[1100px] items-center gap-2 rounded-full border pr-2 pl-4 backdrop-blur-xl transition-[border-color] duration-200",
          far ? "border-foreground/15" : "border-foreground/8",
        )}
      >
        <Link
          href="/"
          aria-label={labels.home}
          className="mr-2 flex items-center"
        >
          <Logo animate={false} className="[--h:1.375rem]" />
        </Link>
        <nav
          aria-label={labels.label}
          className="hidden flex-1 items-center justify-center gap-0.5 md:flex"
        >
          {labels.links.map((l) => (
            <a
              key={l.id}
              href={`#${l.id}`}
              className="text-muted-foreground hover:text-foreground rounded-full px-3 py-1.5 text-sm transition-colors duration-150"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 md:ml-0">
          <LocaleToggle
            locale={locale}
            labels={language}
            className="hidden sm:inline-flex"
          />
          <ThemeToggle labels={theme} />
          <Link
            href="/login"
            className={cn(
              "text-muted-foreground hover:text-foreground hidden rounded-full px-3 py-1.5 text-sm transition-[color,opacity] duration-200 sm:block",
              !far && "pointer-events-none opacity-0",
            )}
            tabIndex={far ? 0 : -1}
          >
            {labels.signIn}
          </Link>
          <Link
            href={demoHref}
            className={cn(
              "btn btn-primary hidden h-9 rounded-full px-4 text-sm transition-opacity duration-200 sm:inline-flex",
              !far && "pointer-events-none opacity-0",
            )}
            tabIndex={far ? 0 : -1}
          >
            {labels.demo}
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? labels.menuClose : labels.menuOpen}
            onClick={() => setOpen((v) => !v)}
            className="hover:bg-foreground/5 grid size-9 place-items-center rounded-full md:hidden"
          >
            {open ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
      </div>
      <nav
        id="landing-menu"
        aria-label={labels.label}
        hidden={!open}
        className="bg-background/95 pointer-events-auto mx-auto mt-2 flex max-w-[1100px] flex-col gap-0.5 rounded-3xl border p-2 backdrop-blur-xl md:hidden"
      >
        {labels.links.map((l) => (
          <a
            key={l.id}
            href={`#${l.id}`}
            onClick={() => setOpen(false)}
            className="hover:bg-foreground/5 rounded-2xl px-4 py-3 text-base"
          >
            {l.label}
          </a>
        ))}
        <Link
          href="/login"
          className="hover:bg-foreground/5 rounded-2xl px-4 py-3 text-base"
        >
          {labels.signIn}
        </Link>
        <LocaleToggle
          locale={locale}
          labels={language}
          className="mx-2 mb-1 w-fit sm:hidden"
        />
      </nav>
    </header>
  );
}
