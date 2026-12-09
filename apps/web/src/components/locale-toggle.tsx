"use client";

import { addTransitionType, startTransition, useState } from "react";
import type t from "@/components/t";
import type { Locale } from "@/i18n/generated";
import { changeLocale } from "@/lib/locale";
import { cn } from "@/lib/utils";

type Labels = { [K in keyof typeof t.language]: string };

export const LOCALES = ["en", "pt"] as const satisfies readonly Locale[];

/**
 * The locale on screen and a switch to another. The cookie is set by a Server
 * Action, which sends the page back in the new language in the same round
 * trip; the transition type cross-fades it.
 */
export function useLocaleSwitch(locale: Locale) {
  const [shown, setShown] = useState(locale);
  const speak = (next: Locale) => {
    if (next === shown) return;
    startTransition(async () => {
      addTransitionType("locale");
      setShown(next);
      await changeLocale(next);
    });
  };
  return { shown, speak };
}

export function LocaleToggle({
  locale,
  labels,
  className,
}: {
  locale: Locale;
  labels: Labels;
  className?: string;
}) {
  const { shown, speak } = useLocaleSwitch(locale);

  return (
    // a segmented control, the same shape as Write / Preview in the panel
    <fieldset
      className={cn(
        "bg-foreground/5 inline-flex h-8 items-center gap-0.5 rounded-lg p-0.5",
        className,
      )}
    >
      <legend className="sr-only">{labels.label}</legend>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={shown === code}
          onClick={() => speak(code)}
          className="tag text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground h-7 min-w-8 rounded-md px-2 text-[0.6875rem] transition-[color,background-color] duration-150 aria-pressed:shadow-[0_1px_2px_oklch(0_0_0/0.2)]"
        >
          {code}
          <span className="sr-only"> {labels[code]}</span>
        </button>
      ))}
    </fieldset>
  );
}
