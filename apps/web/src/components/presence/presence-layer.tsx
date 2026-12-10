"use client";

import {
  type CSSProperties,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { useServices } from "@/lib/api/context";
import { useMe } from "@/lib/api/hooks";
import { type CursorSkin, DEFAULT_SKIN } from "@/lib/api/types";
import type { LanMesh } from "@/lib/realtime/lan";
import type { Peer } from "@/lib/realtime/presence";
import { topics } from "@/lib/realtime/types";
import { CursorGlyph, safeSkin } from "./cursor-glyph";
import { useCursorPrefs } from "./use-cursor-prefs";

/** ~30 updates a second: smooth enough once each frame eases toward the target. */
const SEND_EVERY_MS = 33;
/** Resent while still, so a tab that just opened the board sees everyone. */
const KEEPALIVE_MS = 5000;
/** A peer silent this long left without saying so (a crash, a lost network). */
const EXPIRE_MS = 15_000;

/**
 * Where a pointer is, relative to what is under it: a card or a column plus
 * a fraction of it, else the board. Screens differ, so pixels would land in
 * the wrong place; a card is the same card everywhere.
 */
type Anchor = { task: string } | { column: string } | null;
type Pointer = {
  anchor: Anchor;
  fx: number;
  fy: number;
  /** off the board, or the tab is hidden */
  away?: boolean;
  /** increases per send; LAN and server copies of one update are told apart */
  seq: number;
  skin: CursorSkin;
  /** this tab links directly with peers that also choose LAN */
  lan: boolean;
};

type Seen = {
  peer: Peer;
  pointer: Pointer;
  heard: number;
  /** where the cursor is drawn now, easing toward the pointer */
  drawn: { x: number; y: number } | null;
};

type Shown = { clientId: string; name: string; skin: CursorSkin };

/**
 * A peer's state, checked field by field: anyone on the board can send one,
 * and a malformed anchor would throw inside the frame loop that draws every
 * cursor.
 */
function isPointer(value: unknown): value is Pointer {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  const a = p.anchor as Record<string, unknown> | null;
  const anchorOk =
    a === null ||
    (typeof a === "object" &&
      (typeof a.task === "string" || typeof a.column === "string"));
  return (
    anchorOk &&
    typeof p.seq === "number" &&
    Number.isFinite(p.fx) &&
    Number.isFinite(p.fy) &&
    (p.away === undefined || typeof p.away === "boolean") &&
    typeof p.lan === "boolean"
  );
}

/**
 * Other people's pointers on this board (ADR 0023), each in the skin they
 * picked, and this tab's own pointer sent to them. Through the API's socket,
 * or straight to peers on the same network when this device chose LAN.
 */
export function PresenceLayer({
  root,
  projectId,
}: {
  /** the board element; positions are relative to it */
  root: RefObject<HTMLElement | null>;
  projectId: string;
}) {
  const { presence } = useServices();
  const me = useMe();
  const [prefs] = useCursorPrefs();
  const [shown, setShown] = useState<Shown[]>([]);
  const elements = useRef(new Map<string, HTMLDivElement>());

  const skin = useRef<CursorSkin>(DEFAULT_SKIN);
  skin.current = safeSkin(me.data?.cursor ?? DEFAULT_SKIN);
  const visible = useRef(prefs.showOthers);
  visible.current = prefs.showOthers;

  useEffect(() => {
    const host = root.current;
    if (!presence || !host) return;
    const topic = topics.project(projectId);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new Map<string, Seen>();
    // not 0: after a re-run of this effect, peers still hold the old count
    let seq = Date.now();
    let last: Omit<Pointer, "seq" | "skin" | "lan"> = {
      anchor: null,
      fx: 0,
      fy: 0,
      away: true,
    };
    // the latest pointer event, measured only when it is sent: a move made
    // alone on the board, or between two throttled sends, reads no layout
    let raw: { target: Element | null; x: number; y: number } | null = null;
    let frame = 0;
    let throttle: ReturnType<typeof setTimeout> | undefined;
    let pending = false;

    // LAN mode is opt-in, so its WebRTC code loads only when it is on. Until
    // it has, or if it fails to load, pointers simply go through the server.
    let mesh: LanMesh | null = null;
    let closed = false;
    if (prefs.transport === "lan" && typeof RTCPeerConnection !== "undefined") {
      void import("@/lib/realtime/lan")
        .then(({ LanMesh }) => {
          if (closed) return;
          mesh = new LanMesh(presence, topic, (id, state) => {
            // a direct link only carries pointers; who it is came from the server
            const known = seen.get(id);
            if (known) receive(known.peer, state);
          });
          relinkLan();
          // peers link only with tabs that announced `lan`; the first send
          // went out before the mesh existed, so announce it now, not in 5 s
          send(true);
        })
        .catch(() => {});
    }

    const publishShown = () =>
      setShown(
        [...seen.values()]
          .filter((s) => !s.pointer.away)
          .map((s) => ({
            clientId: s.peer.clientId,
            name: s.peer.name.split(" ")[0] || s.peer.handle,
            skin: safeSkin(s.pointer.skin),
          })),
      );

    const relinkLan = () =>
      mesh?.update(
        [...seen.values()]
          .filter((s) => s.pointer.lan)
          .map((s) => s.peer.clientId),
      );

    /** Turns the latest pointer event into a board-relative position. */
    const measure = () => {
      if (!raw) return;
      const { x, y } = raw;
      // the card may be gone by the time this sends; a detached node measures
      // as an empty box, so fall back to the board itself
      const target = raw.target?.isConnected ? raw.target : null;
      raw = null;
      const card = target?.closest<HTMLElement>("[data-task-id]");
      const column = card
        ? null
        : target?.closest<HTMLElement>("[data-column]");
      const el = card ?? column ?? host;
      const r = el.getBoundingClientRect();
      last = {
        anchor: card
          ? { task: card.dataset.taskId ?? "" }
          : column
            ? { column: column.dataset.column ?? "" }
            : null,
        fx: r.width ? (x - r.left) / r.width : 0,
        fy: r.height ? (y - r.top) / r.height : 0,
      };
    };

    /** Sends this tab's pointer: direct to LAN peers, through the server to the rest. */
    const send = (viaServer: boolean) => {
      measure();
      seq += 1;
      const pointer: Pointer = {
        ...last,
        seq,
        skin: skin.current,
        lan: mesh !== null,
      };
      const reached = mesh?.send(pointer) ?? new Set<string>();
      const someoneElse = [...seen.keys()].some((id) => !reached.has(id));
      if (viaServer || someoneElse) presence.sendPresence(topic, pointer);
    };

    function receive(peer: Peer, state: unknown) {
      if (peer.clientId === presence?.clientId) return;
      if (state === null) {
        seen.delete(peer.clientId);
        relinkLan();
        publishShown();
        return;
      }
      if (!isPointer(state)) return;
      const known = seen.get(peer.clientId);
      // the same update can arrive twice: direct and through the server
      if (known && state.seq <= known.pointer.seq) return;
      const changed =
        !known ||
        known.pointer.away !== state.away ||
        JSON.stringify(known.pointer.skin) !== JSON.stringify(state.skin) ||
        known.pointer.lan !== state.lan;
      seen.set(peer.clientId, {
        peer,
        pointer: state,
        heard: Date.now(),
        drawn: known?.drawn ?? null,
      });
      if (!known) send(true); // a newcomer: let them see this tab now, not in 5 s
      if (changed) {
        relinkLan();
        publishShown();
      }
      if (!frame) frame = requestAnimationFrame(draw);
    }

    const offPresence = presence.onPresence((m) => {
      if (m.topic === topic) receive(m.from, m.state);
    });

    const boardRect = () => host.getBoundingClientRect();

    /** a point on the board for a pointer, or null if its card is not shown here */
    const locate = (pointer: Pointer, b: DOMRect) => {
      const anchor = pointer.anchor;
      const el =
        anchor && "task" in anchor
          ? host.querySelector(`[data-task-id="${CSS.escape(anchor.task)}"]`)
          : anchor && "column" in anchor
            ? host.querySelector(`[data-column="${CSS.escape(anchor.column)}"]`)
            : host;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: r.left - b.left + r.width * pointer.fx,
        y: r.top - b.top + r.height * pointer.fy,
      };
    };

    function draw() {
      frame = 0;
      let moving = false;
      // every layout read first, then every style write: alternating them
      // made the browser recompute layout once per cursor, per frame
      const board = boardRect();
      const goals = [...seen].map(([id, s]) => {
        const el = elements.current.get(id);
        if (!el || s.pointer.away || !visible.current) return null;
        return { s, el, goal: locate(s.pointer, board) };
      });
      for (const item of goals) {
        if (!item) continue;
        const { s, el, goal } = item;
        if (!goal) {
          el.style.visibility = "hidden";
          continue;
        }
        const from = s.drawn ?? goal;
        // ease a third of the way per frame: ~30 updates a second look continuous
        const k = still ? 1 : 0.35;
        const x = from.x + (goal.x - from.x) * k;
        const y = from.y + (goal.y - from.y) * k;
        s.drawn = { x, y };
        el.style.translate = `${x}px ${y}px`;
        el.style.visibility = "visible";
        if (Math.abs(goal.x - x) > 0.5 || Math.abs(goal.y - y) > 0.5)
          moving = true;
      }
      if (moving) frame = requestAnimationFrame(draw);
    }

    const point = (event: PointerEvent) => {
      raw = {
        target: event.target as Element | null,
        x: event.clientX,
        y: event.clientY,
      };
      // alone on the board: nobody to tell, the keepalive covers newcomers
      if (seen.size === 0) return;
      if (throttle) {
        pending = true;
        return;
      }
      send(false);
      throttle = setTimeout(function flush() {
        throttle = undefined;
        if (pending) {
          pending = false;
          send(false);
          throttle = setTimeout(flush, SEND_EVERY_MS);
        }
      }, SEND_EVERY_MS);
    };
    const leave = () => {
      raw = null;
      last = { ...last, away: true };
      if (seen.size) send(false);
    };

    host.addEventListener("pointermove", point);
    host.addEventListener("pointerleave", leave);
    send(true);
    const keepalive = setInterval(() => {
      // a dropped LAN link is offered again here
      relinkLan();
      send(true);
    }, KEEPALIVE_MS);
    // a hidden tab is not looking at the board: no cursor frozen on a card
    const hidden = () => {
      if (document.visibilityState === "hidden") leave();
    };
    document.addEventListener("visibilitychange", hidden);
    const expire = setInterval(() => {
      const before = seen.size;
      for (const [id, s] of seen) {
        if (Date.now() - s.heard > EXPIRE_MS) seen.delete(id);
      }
      if (seen.size !== before) {
        relinkLan();
        publishShown();
      }
    }, EXPIRE_MS / 3);

    return () => {
      host.removeEventListener("pointermove", point);
      host.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", hidden);
      clearTimeout(throttle);
      clearInterval(keepalive);
      clearInterval(expire);
      cancelAnimationFrame(frame);
      offPresence();
      closed = true;
      mesh?.close();
      presence.sendPresence(topic, null);
    };
  }, [root, presence, projectId, prefs.transport]);

  if (!presence || !prefs.showOthers) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden">
      {shown.map((peer) => (
        <div
          key={peer.clientId}
          ref={trackNode(elements.current, peer.clientId)}
          className="agent-cursor"
          style={{ "--c": `var(--label-${peer.skin.color})` } as CSSProperties}
          data-peer={peer.clientId}
        >
          <CursorGlyph skin={peer.skin} />
          <span className="agent-cursor__tag">
            <span className="font-medium">{peer.name}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * A ref callback that keeps `id`'s cursor node in `nodes` while it is mounted.
 * A peer that left takes its node along: every page load is a new peer id, so
 * keeping them grew the map for as long as the board stayed open.
 */
export function trackNode(nodes: Map<string, HTMLDivElement>, id: string) {
  return (el: HTMLDivElement | null) => {
    if (!el) {
      nodes.delete(id);
      return;
    }
    nodes.set(id, el);
    // hidden until the first frame places it
    if (!el.style.translate) el.style.visibility = "hidden";
  };
}
