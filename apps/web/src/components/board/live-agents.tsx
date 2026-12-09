"use client";

import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { useT } from "@/i18n/use-t";
import { useServices } from "@/lib/api/context";
import type { LabelColor, Task } from "@/lib/api/types";
import { type RealtimeEvent, topics } from "@/lib/realtime/types";
import { PICKUP_MS } from "./use-remote-motion";

const GLIDE_MS = 280;
/** A cursor fades out this long after its agent's last write… */
const IDLE_MS = 6000;
/** …and leaves the DOM once the fade is over. */
const FADE_MS = 200;
/** Names are self-declared: a token sending a new one per write must not pile cursors up. */
const MAX_CURSORS = 8;
const ease = (k: number) => 1 - (1 - k) ** 3;

type Point = { x: number; y: number };
type Cursor = {
  key: string;
  name: string;
  color: LabelColor;
  owner: string;
  says?: string;
  idle: boolean;
};

/**
 * Agents writing to this project through the API with an access token
 * (ADR 0022). An agent has no mouse: each write it makes arrives as a
 * realtime event carrying its self-declared name and colour plus its owner,
 * and its cursor glides to the card it touched. Cursors move by style
 * writes, not re-renders.
 */
export function LiveAgentLayer({
  root,
  projectId,
  tasks,
}: {
  /** the board element; cursor coordinates are relative to it */
  root: RefObject<HTMLElement | null>;
  projectId: string;
  tasks: Task[];
}) {
  const t = useT();
  const { realtime } = useServices();
  const [cursors, setCursors] = useState<Cursor[]>([]);
  const elements = useRef(new Map<string, HTMLDivElement | null>());

  // Identifiers by task id, kept after a task leaves the list: a delete
  // event names a task the board no longer shows.
  const identifiers = useRef(new Map<string, string>());
  for (const task of tasks) identifiers.current.set(task.id, task.identifier);
  const strings = useRef(t.components.board.liveAgents);
  strings.current = t.components.board.liveAgents;

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const positions = new Map<string, Point>();
    const frames = new Map<string, number>();
    const timers = new Map<string, ReturnType<typeof setTimeout>>();

    const place = (key: string, { x, y }: Point) => {
      const el = elements.current.get(key);
      if (!el) return;
      el.style.translate = `${x}px ${y}px`;
      el.style.visibility = "visible";
    };
    /** a point on a card, relative to the board, or null if it is not shown */
    const onCard = (taskId: string): Point | null => {
      const el = host.querySelector(`[data-task-id="${taskId}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const b = host.getBoundingClientRect();
      return {
        x: Math.min(b.width - 8, Math.max(8, r.left - b.left + r.width * 0.7)),
        y: Math.min(b.height - 8, Math.max(8, r.top - b.top + r.height * 0.55)),
      };
    };
    /** Moves the cursor to `target`, re-measured every frame, then calls `done`. */
    const travel = (
      key: string,
      target: () => Point | null,
      ms: number,
      done?: () => void,
    ) => {
      cancelAnimationFrame(frames.get(key) ?? 0);
      const goal = target();
      if (!goal) return;
      // first sighting: enter from just above and left of the target
      const from = positions.get(key) ?? { x: goal.x - 48, y: goal.y - 48 };
      const start = performance.now();
      const step = (now: number) => {
        // a card may be sliding into place (use-remote-motion): follow it
        const to = target() ?? goal;
        const k = still ? 1 : Math.min(1, (now - start) / ms);
        const pos = {
          x: from.x + (to.x - from.x) * ease(k),
          y: from.y + (to.y - from.y) * ease(k),
        };
        positions.set(key, pos);
        place(key, pos);
        if (k < 1) frames.set(key, requestAnimationFrame(step));
        else done?.();
      };
      frames.set(key, requestAnimationFrame(step));
    };
    /**
     * Glides to the card, or to `pickedUp` when the card is gone (deleted).
     * A moved card is reached where it was first, then carried along while
     * it slides to its new place.
     */
    const glide = (
      key: string,
      taskId: string,
      pickedUp: Point | null,
      carries: boolean,
    ) => {
      const toCard = () => onCard(taskId) ?? pickedUp;
      if (carries && pickedUp) {
        travel(
          key,
          () => pickedUp,
          PICKUP_MS,
          () => travel(key, toCard, GLIDE_MS),
        );
      } else {
        travel(key, toCard, GLIDE_MS);
      }
    };
    const forget = (key: string) => {
      cancelAnimationFrame(frames.get(key) ?? 0);
      clearTimeout(timers.get(key));
      positions.delete(key);
      frames.delete(key);
      timers.delete(key);
      elements.current.delete(key);
    };

    const describe = (event: RealtimeEvent) => {
      const L = strings.current;
      if (event.type === "task.created") {
        identifiers.current.set(event.task.id, event.task.identifier);
      }
      const id = (taskId: string) => identifiers.current.get(taskId);
      switch (event.type) {
        case "task.created":
          return {
            taskId: event.task.id,
            says: L.created({ id: event.task.identifier }),
          };
        case "task.updated": {
          const name = id(event.taskId);
          const say = event.changes.status ? L.moved : L.edited;
          return {
            taskId: event.taskId,
            says: name ? say({ id: name }) : undefined,
          };
        }
        case "task.deleted": {
          const name = id(event.taskId);
          return {
            taskId: event.taskId,
            says: name ? L.deleted({ id: name }) : undefined,
          };
        }
        default:
          return null;
      }
    };

    const off = realtime.subscribe(topics.project(projectId), (event) => {
      if (!event.agent) return;
      const action = describe(event);
      if (!action) return;
      const key = `${event.actorId}:${event.agent.name}`;
      // Measured now, before React renders the patched list: a deleted card
      // may still be in the DOM here, and is gone by the next frame.
      const lastSeen = onCard(action.taskId);
      if (!lastSeen && !positions.has(key) && event.type === "task.deleted") {
        // nothing on screen to point at, and no cursor to leave the words on
        return;
      }
      const cursor: Cursor = {
        key,
        name: event.agent.name,
        color: event.agent.color,
        owner: event.agent.owner,
        says: action.says,
        idle: false,
      };
      setCursors((list) => {
        const rest = list.filter((c) => c.key !== key);
        // the latest write takes a slot; the oldest cursor leaves
        const over = Math.max(0, rest.length - (MAX_CURSORS - 1));
        for (const c of rest.slice(0, over)) forget(c.key);
        return [...rest.slice(over), cursor];
      });
      // two frames: React renders the cursor and the patched card first
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          glide(
            key,
            action.taskId,
            lastSeen,
            event.type === "task.updated" &&
              Boolean(event.changes.status || event.changes.rank),
          ),
        ),
      );
      clearTimeout(timers.get(key));
      timers.set(
        key,
        setTimeout(() => {
          setCursors((list) =>
            list.map((c) => (c.key === key ? { ...c, idle: true } : c)),
          );
          timers.set(
            key,
            setTimeout(() => {
              forget(key);
              setCursors((list) => list.filter((c) => c.key !== key));
            }, FADE_MS),
          );
        }, IDLE_MS),
      );
    });

    return () => {
      off();
      for (const frame of frames.values()) cancelAnimationFrame(frame);
      for (const timer of timers.values()) clearTimeout(timer);
    };
  }, [root, realtime, projectId]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {cursors.map((cursor) => (
        <div
          key={cursor.key}
          ref={(el) => {
            if (!el) return;
            elements.current.set(cursor.key, el);
            // hidden until its first glide places it, not flashed at the corner
            if (!el.style.translate) el.style.visibility = "hidden";
          }}
          className="agent-cursor transition-opacity duration-200 ease-(--ease-out)"
          style={
            {
              "--c": `var(--label-${cursor.color})`,
              opacity: cursor.idle ? 0 : 1,
            } as CSSProperties
          }
          data-agent={cursor.name}
        >
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
            <path
              d="M2 1.5 14 7l-5.2 1.5L6.6 14z"
              fill="var(--c)"
              stroke="var(--background)"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
          <span className="agent-cursor__tag">
            <span className="font-medium">{cursor.name}</span>
            <span className="opacity-70">· @{cursor.owner}</span>
            {cursor.says && (
              <span className="agent-cursor__says">{cursor.says}</span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
