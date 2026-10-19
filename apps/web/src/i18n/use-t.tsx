"use client";

import { createContext, type ReactNode, useContext } from "react";
import { type Locale, translations } from "./generated";

/** The shape of one locale's dictionary (both locales share it). */
export type Dict = (typeof translations)["en"];

const LocaleContext = createContext<Locale>("en");

/**
 * better-intl's client `t` is fixed when the module loads, so a language
 * switch would not reach client components that import it. The root layout
 * (a server component) knows the request's locale and passes it down here;
 * `useT()` reads the matching dictionary, so a switch re-renders everything.
 */
export function LocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

export function useT(): Dict {
  return translations[useContext(LocaleContext)] as unknown as Dict;
}
