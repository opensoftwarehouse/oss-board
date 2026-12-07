"use client";

import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { useT } from "@/i18n/use-t";
import { type AgentAction, planAction } from "@/lib/agents/plan";
import type { Label, Task, UpdateTaskInput } from "@/lib/api/types";

// Sample identities. The real ones arrive with the MCP server (ADR 0007).
const AGENTS = [
  { id: "claude", name: "Claude", hue: "orange" },
  { id: "codex", name: "Codex", hue: "blue" },
] as const;
type AgentId = (typeof AGENTS)[number]["id"];

const STORAGE_KEY = "oss.demo.agents";

/** Whether the demo agents run, saved per browser. Off on first paint (the
 *  server cannot know), then restored from storage. */
export function useAgentsToggle() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(STORAGE_KEY) === "on");
    } catch {
      // storage blocked: agents stay off
    }
  }, []);
  const toggle = () =>
    setOn((prev) => {
      try {
        localStorage.setItem(STORAGE_KEY, prev ? "off" : "on");
      } catch {
        // keep the in-memory choice
      }
      return !prev;
    });
  return [on, toggle] as const;
}

const GLIDE_MS = 900;
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(id);
      reject(signal.reason);
    });
  });
const ease = (k: number) => 1 - (1 - k) ** 3;

/**
 * Simulated MCP agents working the board: each has a cursor that glides to a
 * card, says what it is doing, and makes the change through the same
 * mutations a person's click makes, so it is optimistic, persisted and
 * broadcast to other tabs. Cursors move by style writes, not re-renders.
 */
export function AgentLayer({
  root,
  tasks,
  labels,
  busy,
  paused,
  onMove,
  onUpdate,
}: {
  /** the board element; cursor coordinates are relative to it */
  root: RefObject<HTMLElement | null>;
  tasks: Task[];
  labels: Label[];
  /** tasks a person is working on; agents leave them alone */
  busy: ReadonlySet<string>;
  /** a drag is live: agents finish their glide and wait */
  paused: boolean;
  onMove: (task: Task, to: Task["status"]) => void;
  onUpdate: (task: Task, patch: UpdateTaskInput) => void;
}) {
  const t = useT();
  const A = t.components.board.agents;
  const [says, setSays] = useState<Partial<Record<AgentId, string>>>({});
  const cursors = useRef<Partial<Record<AgentId, HTMLDivElement | null>>>({});

  // the loops read the latest props through this, not through their closure
  const live = useRef({ tasks, labels, busy, paused, onMove, onUpdate, A });
  live.current = { tasks, labels, busy, paused, onMove, onUpdate, A };

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const abort = new AbortController();
    const { signal } = abort;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const claimed = new Set<string>();

    const place = (id: AgentId, x: number, y: number) => {
      const el = cursors.current[id];
      if (el) el.style.translate = `${x}px ${y}px`;
    };
    /** a point on `el`, relative to the board, or null if it left the DOM */
    const spot = (el: Element | null, fx: number, fy: number) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const b = host.getBoundingClientRect();
      return {
        x: Math.min(b.width - 8, Math.max(8, r.left - b.left + r.width * fx)),
        y: Math.min(b.height - 8, Math.max(8, r.top - b.top + r.height * fy)),
      };
    };
    const card = (id: string) => host.querySelector(`[data-task-id="${id}"]`);
    const column = (status: string) =>
      host.querySelector(`[data-column="${status}"]`);

    const run = async (id: AgentId, index: number) => {
      const pos = { x: 120 + index * 260, y: 220 };
      place(id, pos.x, pos.y);
      // the target is re-measured every frame, so a card that moves under
      // the cursor (another agent, a realtime update) is still followed
      const glide = async (target: () => { x: number; y: number } | null) => {
        const from = { ...pos };
        const start = performance.now();
        await new Promise<void>((done) => {
          const step = (now: number) => {
            if (signal.aborted) return done();
            const goal = target();
            if (!goal) return done();
            const k = still ? 1 : Math.min(1, (now - start) / GLIDE_MS);
            pos.x = from.x + (goal.x - from.x) * ease(k);
            pos.y = from.y + (goal.y - from.y) * ease(k);
            place(id, pos.x, pos.y);
            if (k < 1) requestAnimationFrame(step);
            else done();
          };
          requestAnimationFrame(step);
        });
      };
      const say = (text?: string) => setSays((s) => ({ ...s, [id]: text }));

      await sleep(600 + index * 1400, signal);
      for (;;) {
        while (live.current.paused) await sleep(400, signal);
        const busy = new Set([...live.current.busy, ...claimed]);
        const action: AgentAction | null = planAction(
          live.current.tasks,
          live.current.labels,
          busy,
        );
        if (!action) {
          say();
          await sleep(3000, signal);
          continue;
        }
        const { task } = action;
        claimed.add(task.id);
        try {
          const fx = 0.55 + Math.random() * 0.3;
          const fy = 0.35 + Math.random() * 0.4;
          say(live.current.A.reading({ id: task.identifier }));
          await glide(() => spot(card(task.id), fx, fy));
          await sleep(700, signal);
          if (live.current.paused) continue;

          const L = live.current.A;
          if (action.kind === "move") {
            say(L.moving({ id: task.identifier }));
            // carry it to the bottom of the next column, then drop
            await glide(() => spot(column(action.to), 0.5, 0.25));
            if (live.current.paused) continue;
            live.current.onMove(task, action.to);
            await sleep(120, signal);
            await glide(() => spot(card(task.id), fx, fy));
          } else if (action.kind === "label") {
            say(L.labelling({ id: task.identifier, label: action.label.name }));
            await sleep(500, signal);
            live.current.onUpdate(task, {
              labelIds: [...task.labelIds, action.label.id],
            });
          } else {
            say(L.prioritising({ id: task.identifier }));
            await sleep(500, signal);
            live.current.onUpdate(task, { priority: action.to });
          }
          await sleep(900, signal);
          say();
          await sleep(1200 + Math.random() * 1800, signal);
        } finally {
          claimed.delete(task.id);
        }
      }
    };

    AGENTS.forEach((agent, i) => {
      run(agent.id, i).catch(() => {
        // aborted on unmount: nothing to clean up beyond the loop itself
      });
    });
    return () => abort.abort();
  }, [root]);

  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {AGENTS.map((agent) => (
        <div
          key={agent.id}
          ref={(el) => {
            cursors.current[agent.id] = el;
          }}
          className="agent-cursor"
          style={{ "--c": `var(--label-${agent.hue})` } as CSSProperties}
          data-agent={agent.id}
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
            <span className="font-medium">{agent.name}</span>
            <span className="opacity-70">· MCP</span>
            {says[agent.id] && (
              <span className="agent-cursor__says">{says[agent.id]}</span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
