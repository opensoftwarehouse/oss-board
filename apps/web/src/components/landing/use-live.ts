"use client";

import { type RefObject, useEffect, useState } from "react";

/**
 * Whether a looping figure should play: on screen, on a visible tab, and
 * not under reduced motion. Off screen its timers stop, so a part of the
 * page nobody is looking at costs no style or paint work.
 */
export function useLive(ref: RefObject<Element | null>) {
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let onscreen = false;
    const update = () => setLive(onscreen && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      onscreen = e.isIntersecting;
      update();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref]);

  return live;
}
