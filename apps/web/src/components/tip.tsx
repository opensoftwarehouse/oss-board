"use client";

import type { ReactElement } from "react";
import { Tooltip, TooltipPopup, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Tooltip for an icon-only control. The provider (app/providers.tsx) makes the
 * first one wait and the ones opened right after it appear at once.
 */
export function Tip({
  label,
  shortcut,
  children,
}: {
  label: string;
  shortcut?: string;
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipPopup>
        {label}
        {shortcut && (
          <kbd className="label text-muted-foreground ml-2 text-[0.625rem]">
            {shortcut}
          </kbd>
        )}
      </TooltipPopup>
    </Tooltip>
  );
}
