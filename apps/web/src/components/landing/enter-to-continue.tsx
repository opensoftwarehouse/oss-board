"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** The product is keyboard-first, so the landing is too: Enter anywhere on
 *  the page opens the demo, unless focus sits on another control. */
export function EnterToContinue({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    router.prefetch(href);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
        return;
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body) return;
      e.preventDefault();
      router.push(href);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [router, href]);
  return null;
}
