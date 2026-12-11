import type { CSSProperties } from "react";
import { Cursor } from "./bits";

const dim = (i: number) => ({ "--i": i }) as CSSProperties;

/** A lane with two settled cards and the mold forming under them. */
export function MoldStage() {
  return (
    <div className="grid size-full place-items-center p-6 sm:p-10">
      <div className="bg-background/60 w-full max-w-sm space-y-2.5 rounded-2xl border p-3 backdrop-blur-md">
        {[
          "Command palette: open a task by id",
          "Members page: roles and invites",
        ].map((t, i) => (
          <div key={t} className="bg-card rounded-xl border p-3">
            <div className="num text-muted-foreground mb-1 text-[0.6875rem]">
              OSS-{6 + i}
            </div>
            <div className="text-[0.8125rem]">{t}</div>
          </div>
        ))}
        <div className="relative overflow-hidden rounded-xl border border-dashed p-3">
          <div aria-hidden className="landing-mold absolute inset-0" />
          <div className="num text-muted-foreground relative mb-2 text-[0.6875rem]">
            OSS-13
          </div>
          <div className="relative mb-3 h-3 overflow-hidden">
            <div className="landing-type bg-foreground/30 h-full rounded" />
          </div>
          <div className="relative flex gap-1.5">
            {["w-9", "w-14", "w-11"].map((w) => (
              <span
                key={w}
                className={`h-4 rounded-full border border-dashed ${w}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Three lanes of faint cards with three named pointers drifting over them. */
export function PointersStage() {
  const lane = (n: number) => (
    <div className="bg-foreground/4 space-y-2 rounded-xl p-2">
      {Array.from({ length: n }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
          key={i}
          className="bg-card rounded-lg border p-2.5"
        >
          <div className="bg-foreground/15 mb-1.5 h-2 w-2/3 rounded-full" />
          <div className="bg-foreground/8 h-2 w-1/3 rounded-full" />
        </div>
      ))}
    </div>
  );
  const drift = (
    left: string,
    top: string,
    dx: string,
    dy: string,
    t: string,
    dl: string,
  ) =>
    ({
      left,
      top,
      "--dx": dx,
      "--dy": dy,
      "--t": t,
      "--dl": dl,
    }) as CSSProperties;
  return (
    <div className="relative size-full p-6 sm:p-10">
      <div className="grid h-full grid-cols-3 gap-3">
        {lane(3)}
        {lane(2)}
        {lane(3)}
      </div>
      <div
        className="landing-drift absolute"
        style={drift("14%", "22%", "120px", "70px", "9s", "0s")}
      >
        <Cursor name="Marina" h={350} shape="arrow" />
      </div>
      <div
        className="landing-drift absolute"
        style={drift("58%", "40%", "-130px", "60px", "11s", "-3s")}
      >
        <Cursor name="Luan" h={150} shape="ring" />
      </div>
      <div
        className="landing-drift absolute"
        style={drift("34%", "68%", "140px", "-60px", "10s", "-6s")}
      >
        <Cursor name="Caio" h={55} shape="dot" />
      </div>
    </div>
  );
}

/** Tool calls arriving one after another, each from a named agent. */
export function AgentsStage() {
  const lines: [string, string, string][] = [
    ["Claude", "move_task", '{ task: "OSS-4", status: "done" }'],
    ["Codex", "update_task", '{ task: "OSS-6", priority: "high" }'],
    [
      "Claude",
      "create_task",
      '{ project: "OSS", title: "Write the changelog" }',
    ],
    ["Codex", "assign_task", '{ task: "OSS-8", assignee: "marinacosta" }'],
  ];
  return (
    <div className="grid size-full place-items-center p-6 sm:p-10">
      <div className="bg-background/70 w-full max-w-lg rounded-2xl border p-4 backdrop-blur-md">
        <div className="text-muted-foreground mb-3 flex items-center gap-2 text-xs">
          <span className="size-1.5 rounded-full bg-[oklch(var(--label-l)_var(--label-ch)_150)]" />
          MCP
        </div>
        <ul className="num space-y-2.5 text-[0.8125rem] leading-snug">
          {lines.map(([who, tool, args], i) => (
            <li key={tool} className="landing-line" style={dim(i)}>
              <span className="text-muted-foreground">{who} · @di0rio</span>
              <br />
              <b className="font-medium">{tool}</b>{" "}
              <span className="text-muted-foreground [overflow-wrap:anywhere]">
                {args}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
