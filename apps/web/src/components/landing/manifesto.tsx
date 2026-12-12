"use client";

import { useEffect, useRef } from "react";

/**
 * Air's scroll-read paragraph: the words light up from muted to ink as the
 * block crosses the middle of the screen. Writes one CSS variable per frame,
 * no re-renders. Under reduced motion every word is lit.
 */
export function Manifesto({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.style.setProperty("--lit", String(words.length));
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      // 0 when the block's top reaches 80% of the screen, 1 when its
      // bottom reaches 45%
      const start = innerHeight * 0.8;
      const end = innerHeight * 0.45;
      const p = (start - r.top) / (start - end + r.height);
      const lit = Math.max(0, Math.min(1, p)) * words.length;
      el.style.setProperty("--lit", lit.toFixed(2));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, [words.length]);

  return (
    <p ref={ref} className="manifesto">
      {words.map((w, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: words repeat; order is the identity
        <span key={i} style={{ "--i": i } as React.CSSProperties}>
          {w}{" "}
        </span>
      ))}
    </p>
  );
}
