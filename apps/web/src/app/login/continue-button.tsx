"use client";

import Link from "next/link";
import { type ReactNode, useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { DATA_SOURCE } from "@/lib/data-source";
import { RETURN_PARAM, safeReturnPath } from "@/lib/return-path";

/** Where GitHub sends people back by default; /start picks their workspace. */
const AFTER_SIGN_IN = "/start";

function continueToApp() {
  // read at click time, not render: the login page stays static per locale
  const next = new URLSearchParams(window.location.search).get(RETURN_PARAM);
  void authClient.signIn.social({
    provider: "github",
    callbackURL: safeReturnPath(next) ?? AFTER_SIGN_IN,
  });
}

/**
 * The login CTA. The demo opens the sample board; the real backend signs in
 * with GitHub. Enter anywhere on the page does the same, since the product is
 * keyboard-first, unless focus sits on another control.
 */
export function ContinueButton({
  demoHref,
  className,
  children,
}: {
  demoHref: string;
  className: string;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
        return;
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body) return;
      e.preventDefault();
      if (DATA_SOURCE === "api") continueToApp();
      else window.location.assign(demoHref);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [demoHref]);

  return DATA_SOURCE === "api" ? (
    <button type="button" className={className} onClick={continueToApp}>
      {children}
    </button>
  ) : (
    <Link href={demoHref} className={className}>
      {children}
    </Link>
  );
}
