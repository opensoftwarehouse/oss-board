"use client";

import { type CSSProperties, type ReactNode, useRef } from "react";
import { CursorGlyph, safeSkin } from "@/components/presence/cursor-glyph";
import { useCursorPrefs } from "@/components/presence/use-cursor-prefs";
import { useT } from "@/i18n/use-t";
import { useMe, useUpdateCursor } from "@/lib/api/hooks";
import {
  CURSOR_SHAPES,
  CURSOR_SIZES,
  type CursorSkin,
  DEFAULT_SKIN,
  LABEL_COLORS,
} from "@/lib/api/types";

/** A row of toggle buttons, the same control as the token scope picker. */
function Choice<T extends string>({
  legend,
  options,
  value,
  label,
  onChange,
}: {
  legend: string;
  options: readonly T[];
  value: T;
  label: (option: T) => ReactNode;
  onChange: (option: T) => void;
}) {
  return (
    <fieldset className="flex w-fit rounded-lg p-0.5 shadow-[inset_0_0_0_1px_var(--border)]">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className="label text-muted-foreground aria-pressed:bg-foreground/10 aria-pressed:text-foreground flex h-8 items-center gap-1.5 rounded-md px-3"
        >
          {label(option)}
        </button>
      ))}
    </fieldset>
  );
}

/**
 * How this person's pointer looks on other people's boards, saved on their
 * account, and how this device shows and sends pointers (ADR 0023).
 */
export function CursorSettings() {
  const t = useT();
  const L = t.components.account.cursor;
  const me = useMe();
  const save = useUpdateCursor();
  const [prefs, setPrefs] = useCursorPrefs();
  const skin = safeSkin(me.data?.cursor ?? DEFAULT_SKIN);
  // The last choice, not the last render: two quick clicks must not have the
  // second save the skin from before the first.
  const latest = useRef(skin);
  if (!save.isPending) latest.current = skin;
  const change = (patch: Partial<CursorSkin>) => {
    latest.current = { ...latest.current, ...patch };
    save.mutate(latest.current);
  };

  return (
    <section className="border-t px-4 py-8 sm:px-8">
      <h2 className="text-[0.9375rem] font-medium">{L.title}</h2>
      <p className="text-muted-foreground mt-1 mb-5 text-[0.8125rem]">
        {L.lead}
      </p>

      <div className="flex flex-wrap items-start gap-8">
        <div className="grid gap-4">
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="tag text-muted-foreground mb-2">
              {L.color}
            </legend>
            {LABEL_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-pressed={skin.color === color}
                aria-label={t.components.account.cursor.colors[color]}
                onClick={() => change({ color })}
                className="aria-pressed:ring-foreground size-7 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-(--background)"
                style={{ background: `var(--label-${color})` } as CSSProperties}
              />
            ))}
          </fieldset>
          <div className="grid gap-2">
            <span className="tag text-muted-foreground">{L.shape}</span>
            <Choice
              legend={L.shape}
              options={CURSOR_SHAPES}
              value={skin.shape}
              label={(shape) => (
                <>
                  <CursorGlyph skin={{ ...skin, shape, size: "s" }} />
                  {L.shapes[shape]}
                </>
              )}
              onChange={(shape) => change({ shape })}
            />
          </div>
          <div className="grid gap-2">
            <span className="tag text-muted-foreground">{L.size}</span>
            <Choice
              legend={L.size}
              options={CURSOR_SIZES}
              value={skin.size}
              label={(size) => L.sizes[size]}
              onChange={(size) => change({ size })}
            />
          </div>
        </div>

        {/* what others see, on a card-coloured patch like the board */}
        <div
          className="bg-foreground/4 relative grid h-36 w-56 place-items-center"
          data-testid="cursor-preview"
        >
          <div
            className="agent-cursor static!"
            style={{ "--c": `var(--label-${skin.color})` } as CSSProperties}
          >
            <CursorGlyph skin={skin} />
            <span className="agent-cursor__tag">
              <span className="font-medium">
                {me.data?.name.split(" ")[0] ?? ""}
              </span>
            </span>
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-4">
        <div className="grid gap-2">
          <span className="tag text-muted-foreground">{L.transport}</span>
          <Choice
            legend={L.transport}
            options={["server", "lan"] as const}
            value={prefs.transport}
            label={(mode) => L.transports[mode]}
            onChange={(transport) => setPrefs({ transport })}
          />
          <p className="text-muted-foreground max-w-prose text-[0.8125rem]">
            {L.transportHint[prefs.transport]}
          </p>
        </div>
        <div className="grid gap-2">
          <span className="tag text-muted-foreground">{L.others}</span>
          <Choice
            legend={L.others}
            options={["show", "hide"] as const}
            value={prefs.showOthers ? "show" : "hide"}
            label={(v) => L.othersOptions[v]}
            onChange={(v) => setPrefs({ showOthers: v === "show" })}
          />
        </div>
      </div>
    </section>
  );
}
