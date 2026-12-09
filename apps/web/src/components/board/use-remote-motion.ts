"use client";

import { type RefObject, useEffect } from "react";
import { useServices } from "@/lib/api/context";
import { topics } from "@/lib/realtime/types";

/** How long an agent's cursor takes to reach a card before carrying it off. */
export const PICKUP_MS = 220;
const MOVE_MS = 280;
const ENTER_MS = 200;
// --ease-out in globals.css; the Web Animations API takes no CSS variables
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/**
 * Animates cards that someone else changed: a moved card slides from where
 * it was to where it lands, and a new card fades in, instead of both popping.
 * Remote changes only: a person's own drag already moved the card under
 * their pointer. FLIP: the old box is measured when the event arrives, before
 * React renders the patched list, and the card is animated back from it.
 */
export function useRemoteMotion(
  root: RefObject<HTMLElement | null>,
  projectId: string,
) {
  const { realtime } = useServices();

  useEffect(() => {
    const host = root.current;
    if (!host || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const card = (taskId: string) =>
      host.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(taskId)}"]`);
    let frame = 0;
    const later = (fn: () => void) => {
      // two frames: React commits the patched list in between
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(fn);
      });
    };

    const off = realtime.subscribe(topics.project(projectId), (event) => {
      if (event.type === "task.created") {
        later(() =>
          card(event.task.id)?.animate(
            [
              { opacity: 0, transform: "scale(0.96)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: ENTER_MS, easing: EASE_OUT },
          ),
        );
        return;
      }
      if (event.type !== "task.updated") return;
      if (!event.changes.status && !event.changes.rank) return;
      const before = card(event.taskId)?.getBoundingClientRect();
      if (!before) return;
      later(() => {
        const el = card(event.taskId);
        if (!el) return;
        const after = el.getBoundingClientRect();
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
          {
            duration: MOVE_MS,
            easing: EASE_OUT,
            // an agent's cursor reaches the card first, then carries it
            delay: event.agent ? PICKUP_MS : 0,
            fill: "backwards",
          },
        );
      });
    });
    return () => {
      off();
      // a frame still pending must not animate a card after unmount
      cancelAnimationFrame(frame);
    };
  }, [root, realtime, projectId]);
}
