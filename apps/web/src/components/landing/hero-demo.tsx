"use client";

import { useEffect, useRef, useState } from "react";
import { EmbeddedBoard } from "@/components/board/board-page";
import { ApiProviders } from "@/lib/api/context";
import { createIsolatedDemoServices } from "@/lib/api/services-demo";
import { cn } from "@/lib/utils";

type Scene = "board" | "create" | "agents" | "keys";

type Labels = {
  tabs: string;
  board: string;
  create: string;
  agents: string;
  keys: string;
  caps: Record<Scene, string>;
  typed: string;
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, reduced() ? Math.min(ms, 30) : ms));

/** React owns a textarea's value: set it through the native setter, then tell it. */
function typeInto(el: HTMLTextAreaElement, text: string) {
  const set = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  set?.call(el, text);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function press(target: Element, key: string) {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

/**
 * The real board (the same component as the app's, on sample data of its own)
 * in a window, with four scenes that drive it the way a person would: through
 * its own keys and buttons. Nothing here reaches into the board's state.
 */
export function HeroDemo({ labels }: { labels: Labels }) {
  const [services] = useState(createIsolatedDemoServices);
  const [scene, setScene] = useState<Scene>("board");
  const frame = useRef<HTMLDivElement>(null);
  const token = useRef(0);

  useEffect(
    () => () => {
      token.current += 1;
    },
    [],
  );

  const board = () =>
    frame.current?.querySelector<HTMLElement>('[data-testid="board"]') ?? null;
  const agentsToggle = () =>
    frame.current?.querySelector<HTMLElement>("[data-agents-toggle]") ?? null;

  /** The board loads after hydration; give it a moment before a scene starts. */
  async function ready(my: number) {
    for (let i = 0; i < 40 && !board(); i++) {
      if (my !== token.current) return null;
      await wait(100);
    }
    return board();
  }

  async function run(next: Scene) {
    const my = ++token.current;
    setScene(next);
    const root = await ready(my);
    if (!root || my !== token.current) return;

    // back to a calm board: agents off, composer put away
    if (
      next !== "agents" &&
      agentsToggle()?.getAttribute("aria-pressed") === "true"
    ) {
      agentsToggle()?.click();
    }
    const live = document.activeElement;
    if (live && root.contains(live)) press(live, "Escape");

    if (next === "agents") {
      if (agentsToggle()?.getAttribute("aria-pressed") !== "true") {
        agentsToggle()?.click();
      }
    } else if (next === "create") {
      root.focus({ preventScroll: true });
      press(root, "c");
      let field: HTMLTextAreaElement | null = null;
      for (let i = 0; i < 20 && !field; i++) {
        await wait(60);
        field = root.querySelector<HTMLTextAreaElement>(
          "[data-board-composer] textarea",
        );
      }
      if (!field) return;
      await wait(350);
      for (let i = 1; i <= labels.typed.length; i++) {
        if (my !== token.current) return;
        typeInto(field, labels.typed.slice(0, i));
        await wait(45);
      }
      await wait(600);
      if (my !== token.current) return;
      press(field, "Enter");
    } else if (next === "keys") {
      root.focus({ preventScroll: true });
      for (const key of ["j", "j", "3", "j", "4"]) {
        if (my !== token.current) return;
        const active = document.activeElement;
        press(active && root.contains(active) ? active : root, key);
        await wait(750);
      }
    }
  }

  const tabs: [Scene, string][] = [
    ["board", labels.board],
    ["create", labels.create],
    ["agents", labels.agents],
    ["keys", labels.keys],
  ];

  return (
    <div className="mx-auto w-full max-w-[1100px] px-3 sm:px-6">
      <div className="mb-4 flex flex-col items-center gap-3">
        <fieldset className="bg-foreground/5 inline-flex items-center gap-0.5 rounded-full border p-0.5">
          <legend className="sr-only">{labels.tabs}</legend>
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={scene === id}
              onClick={() => run(id)}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm transition-[color,background-color] duration-150 pointer-coarse:py-2.5",
                scene === id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </fieldset>
        <p
          aria-live="polite"
          className="text-muted-foreground min-h-10 max-w-[62ch] text-center text-sm text-pretty"
        >
          {labels.caps[scene]}
        </p>
      </div>
      <div className="landing-stage rounded-[28px] border p-2 sm:p-4">
        <div
          ref={frame}
          className="bg-background flex h-[34rem] flex-col overflow-hidden rounded-2xl border"
        >
          <ApiProviders services={services}>
            <EmbeddedBoard workspaceSlug="oss-house" projectSlug="oss" />
          </ApiProviders>
        </div>
      </div>
    </div>
  );
}
