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
              { opacity: 0, scale: "0.96" },
              { opacity: 1, scale: "1" },
            ],
            { duration: ENTER_MS, easing: EASE_OUT },
          ),
        );
        return;
      }
      if (event.type !== "task.updated") return;
      if (!event.changes.status && !event.changes.rank) return;
      const moved = card(event.taskId);
      // someone dragging this card here owns its position
      if (!moved || moved.hasAttribute("data-dragging")) return;
      const before = moved.getBoundingClientRect();
      later(() => {
        const el = card(event.taskId);
        if (!el || el.hasAttribute("data-dragging")) return;
        const after = el.getBoundingClientRect();
        const dx = before.left - after.left;
        const dy = before.top - after.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        el.animate(
          // `translate`, not `transform`: it composes with the transform
          // the drag-and-drop library sets on the same card
          [{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }],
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
