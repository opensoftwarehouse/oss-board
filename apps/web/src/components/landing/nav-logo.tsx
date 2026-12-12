"use client";

import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

/**
 * The floating bar's mark, as on the oss-house header: once the page
 * scrolls, the s's slide into the coil and only the snake is left; back at
 * the top they come out again. The motion lives in the logo's own CSS
 * (`.logo[data-compact]`), which rests under reduced motion.
 */
export function NavLogo() {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const update = () => setCompact(window.scrollY > 48);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return <Logo animate={false} compact={compact} className="[--h:1.375rem]" />;
}
