"use client";

import { ArrowRight, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmbeddedBoard } from "@/components/board/board-page";
import { useT } from "@/i18n/use-t";
import { ApiProviders } from "@/lib/api/context";
import { createIsolatedDemoPair } from "@/lib/api/services-demo";
import { MemoryBus, MemoryRealtime } from "@/lib/realtime/memory";
import { useRealtimeSync } from "@/lib/realtime/sync";
import { topics } from "@/lib/realtime/types";

/** the demo's seeded project (lib/api/seed.ts), the one both boards show */
const PROJECT = "p_oss";

const TOPICS = [topics.project(PROJECT)];

/** The board, patched by the other window's changes. In the app the shell
 *  listens for the whole workspace; here only the project is on screen. */
function SyncedBoard() {
  useRealtimeSync(TOPICS);
  return (
    <EmbeddedBoard workspaceSlug="oss-house" projectSlug="oss" agents={false} />
  );
}

/**
 * The real board twice, side by side: "you" on the left, "your teammate" on
 * the right, two clients of one demo of their own (nothing reaches the
 * visitor's saved demo). Between them a pill listens on the same realtime
 * bus and names each change as it crosses over, so it is plain what the two
 * windows are for. Agents stay off: the only changes are the visitor's own.
 * The two boards mount only as the section nears the screen: at load they
 * would double the work of hydrating the hero's board, below the fold.
 */
export function Twins({
  you,
  mate,
  hint,
  waiting,
  synced,
  title,
}: {
  you: string;
  mate: string;
  hint: string;
  waiting: string;
  synced: string;
  title: string;
}) {
  const t = useT();
  const [bus] = useState(() => new MemoryBus());
  const [pair] = useState(() => createIsolatedDemoPair(bus, [you, mate]));
  const [last, setLast] = useState<{ text: string; n: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const rt = new MemoryRealtime(bus);
    const off = rt.subscribe(topics.project(PROJECT), (e) => {
      // an update carries only the fields it changed (no id to show)
      let text = "";
      if (e.type === "task.created")
        text = `${e.task.identifier} → ${t.components.status[e.task.status]}`;
      else if (e.type === "task.updated" && e.changes.status)
        text = `→ ${t.components.status[e.changes.status]}`;
      else if (e.type !== "task.updated") return;
      setLast((prev) => ({ text, n: (prev?.n ?? 0) + 1 }));
    });
    return () => {
      off();
      rt.close();
    };
  }, [bus, t]);

  return (
    <div ref={root} className="twins">
      {[you, mate].map((who, i) => (
        <section key={who} className="twin" aria-label={`${title} · ${who}`}>
          <div className="twin__bar">
            <span className="twin__who">
              <span className="twin__avatar" data-i={i} aria-hidden>
                <User className="size-3" />
              </span>
              {who}
            </span>
            {i === 0 && !last && (
              <span className="twin__hint">
                {hint}
                <ArrowRight className="size-3.5" aria-hidden />
              </span>
            )}
          </div>
          {/* same height either way (landing.css), so nothing shifts */}
          <div className="twin__board">
            {near && (
              <ApiProviders services={pair[i]}>
                <SyncedBoard />
              </ApiProviders>
            )}
          </div>
        </section>
      ))}
      <output className="twins__sync" data-live={last ? "" : undefined}>
        <span className="twins__dot" aria-hidden />
        {last ? (
          <span key={last.n} className="twins__msg">
            {last.text ? `${synced} · ${last.text}` : synced}
          </span>
        ) : (
          waiting
        )}
      </output>
    </div>
  );
}
