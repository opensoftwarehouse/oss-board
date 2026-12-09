"use client";

import { Info } from "lucide-react";
import { type CSSProperties, type ReactNode, useRef } from "react";
import { CursorGlyph, safeSkin } from "@/components/presence/cursor-glyph";
import { useCursorPrefs } from "@/components/presence/use-cursor-prefs";
import { DitherScene } from "@/components/scene/dither-scene";
import { Segmented } from "@/components/segmented";
import { Tip } from "@/components/tip";
import { useT } from "@/i18n/use-t";
import { useMe, useUpdateCursor } from "@/lib/api/hooks";
import {
  CURSOR_SHAPES,
  CURSOR_SIZES,
  type CursorSkin,
  DEFAULT_SKIN,
  LABEL_COLORS,
} from "@/lib/api/types";

/** A control with its name above it, the spacing every group here shares. */
function Group({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <span className="text-muted-foreground flex items-center gap-1.5 text-[0.8125rem]">
        {label}
        {aside}
      </span>
      {children}
    </div>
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
      <p className="text-muted-foreground mt-1 text-[0.8125rem]">{L.lead}</p>

      <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="grid content-start gap-6">
          <fieldset className="grid gap-2">
            <legend className="text-muted-foreground mb-2 text-[0.8125rem]">
              {L.color}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {LABEL_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-pressed={skin.color === color}
                  aria-label={t.components.account.cursor.colors[color]}
                  onClick={() => change({ color })}
                  className="aria-pressed:ring-foreground focus-visible:ring-ring size-7 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-(--background) outline-none"
                  style={
                    { background: `var(--label-${color})` } as CSSProperties
                  }
                />
              ))}
            </div>
          </fieldset>
          <Group label={L.shape}>
            <Segmented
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
          </Group>
          <Group label={L.size}>
            <Segmented
              legend={L.size}
              options={CURSOR_SIZES}
              value={skin.size}
              label={(size) => L.sizes[size]}
              onChange={(size) => change({ size })}
            />
          </Group>
        </div>

        {/* what others see, over the board's own field */}
        <div
          className="relative grid h-44 place-items-center overflow-hidden rounded-xl border"
          data-testid="cursor-preview"
        >
          <DitherScene
            className="cursor-preview__field"
            scenes={["topo", "mesh"]}
            cell={3}
            fps={8}
            mask="none"
            interactive={false}
          />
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

      <div className="mt-8 grid gap-6 border-t pt-6">
        <Group
          label={L.transport}
          aside={
            <Tip label={L.transportHint[prefs.transport]}>
              <button
                type="button"
                aria-label={L.transportHint[prefs.transport]}
                className="text-muted-foreground hover:text-foreground grid size-5 place-items-center rounded-full"
              >
                <Info className="size-3.5" />
              </button>
            </Tip>
          }
        >
          <Segmented
            legend={L.transport}
            options={["server", "lan"] as const}
            value={prefs.transport}
            label={(mode) => L.transports[mode]}
            onChange={(transport) => setPrefs({ transport })}
          />
        </Group>
        <Group label={L.others}>
          <Segmented
            legend={L.others}
            options={["show", "hide"] as const}
            value={prefs.showOthers ? "show" : "hide"}
            label={(v) => L.othersOptions[v]}
            onChange={(v) => setPrefs({ showOthers: v === "show" })}
          />
        </Group>
      </div>
    </section>
  );
}
