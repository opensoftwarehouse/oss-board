"use client";

import type { ReactNode } from "react";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Locale } from "@/i18n/generated";
import { LocaleProvider } from "@/i18n/use-t";
import { ApiProviders } from "@/lib/api/context";
import { InputModality } from "@/lib/input-modality";

export function Providers({
  locale,
  children,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <LocaleProvider locale={locale}>
      <ApiProviders>
        {/* The first tooltip waits; ones opened right after it show at once. */}
        <TooltipProvider delay={500} closeDelay={0} timeout={400}>
          <ToastProvider position="bottom-right" timeout={4000}>
            <InputModality />
            {children}
          </ToastProvider>
        </TooltipProvider>
      </ApiProviders>
    </LocaleProvider>
  );
}
