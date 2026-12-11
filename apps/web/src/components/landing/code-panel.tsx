"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const REPO = "https://github.com/opensoftwarehouse/oss-board";

// The steps come from the README ("API mode"); a comment line starts with #.
const SNIPPETS = {
  demo: `# no backend: everything runs in the browser
git clone ${REPO}
cd oss-board
bun install
bun run dev   # http://localhost:3000`,
  api: `# needs Docker, Rust and a GitHub OAuth app
# step by step: README, "API mode"
docker compose up -d
cp crates/api/.env.example crates/api/.env
# fill in DATA_KEYS in crates/api/.env
cp apps/web/.env.example apps/web/.env.local
# in .env.local: NEXT_PUBLIC_DATA_SOURCE=api,
# BETTER_AUTH_SECRET and the GitHub OAuth keys
bun run --filter=@oss/web auth:migrate
bun run dev:all`,
} as const;

type Mode = keyof typeof SNIPPETS;

/** Commands are code, so they stay in English in both locales. */
export function CodePanel({
  labels,
}: {
  labels: {
    source: string;
    demoTitle: string;
    apiTitle: string;
    copy: string;
    copied: string;
  };
}) {
  const [mode, setMode] = useState<Mode>("demo");
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SNIPPETS[mode]);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      // blocked clipboard: the text is selectable
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <span className="text-muted-foreground text-sm">{labels.source}</span>
        <fieldset className="bg-foreground/5 inline-flex h-8 items-center gap-0.5 rounded-full p-0.5">
          <legend className="sr-only">{labels.source}</legend>
          {(["demo", "api"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "num h-7 rounded-full px-3 text-xs transition-[color,background-color] duration-150",
                mode === m
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m}
            </button>
          ))}
        </fieldset>
      </div>
      <div className="bg-card overflow-hidden rounded-2xl border">
        <div className="text-muted-foreground flex items-center justify-between border-b px-4 py-2.5 text-xs">
          <span>{mode === "demo" ? labels.demoTitle : labels.apiTitle}</span>
          <button
            type="button"
            onClick={copy}
            className="hover:text-foreground -mr-2 flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors duration-150 pointer-coarse:min-h-10"
          >
            {done ? (
              <Check className="size-3.5" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {done ? labels.copied : labels.copy}
          </button>
        </div>
        <pre className="num min-h-[11rem] overflow-x-auto p-4 text-[0.8125rem] leading-7 [overflow-wrap:anywhere] whitespace-pre-wrap">
          {SNIPPETS[mode].split("\n").map((line, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: static lines
              key={i}
              className={cn(
                "block",
                line.startsWith("#") && "text-muted-foreground",
              )}
            >
              {line || " "}
            </span>
          ))}
        </pre>
      </div>
    </div>
  );
}
