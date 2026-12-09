"use client";

import { useSyncExternalStore } from "react";
import { ProjectGlyph } from "@/components/project-glyph";
import { DitherScene } from "@/components/scene/dither-scene";
import { useT } from "@/i18n/use-t";

const noSubscribe = () => () => {};
const WIDE = "(min-width: 1024px)";
const onWidth = (change: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
};

/**
 * The new workspace as the sidebar will show it, redrawn on every keystroke,
 * over the landing's living field. Decorative: the form says the same thing.
 */
export function WorkspacePreview({
  name,
  slug,
  project,
  people = [],
}: {
  name: string;
  slug: string;
  /** the first project, once it has a name or a key */
  project?: { name: string; key: string };
  /** GitHub handles invited so far */
  people?: string[];
}) {
  const t = useT();
  const L = t.components.onboarding.newWorkspace;
  // the host only exists in the browser; the server renders without it
  const host = useSyncExternalStore(
    noSubscribe,
    () => window.location.host,
    () => "",
  );
  // hidden below lg; mount the field only where it shows, or a worker draws
  // a canvas nobody sees
  const wide = useSyncExternalStore(
    onWidth,
    () => matchMedia(WIDE).matches,
    () => false,
  );
  const shownName = name.trim() || L.previewName;

  return (
    <div
      aria-hidden
      className="bg-card relative hidden aspect-[5/4] overflow-hidden rounded-2xl border lg:block"
    >
      {wide && (
        <DitherScene
          className="absolute inset-0 size-full opacity-60"
          scenes={["topo", "orbit"]}
          cell={3}
          fps={10}
        />
      )}
      <div className="bg-background absolute top-10 left-10 flex w-64 flex-col gap-5 rounded-xl border p-3">
        <div className="flex items-center gap-2.5 px-1">
          <span className="bg-foreground text-background grid size-8 shrink-0 place-items-center rounded-lg font-mono text-[0.8125rem] font-medium">
            {shownName.slice(0, 1).toUpperCase()}
          </span>
          <span className="grid min-w-0 leading-tight">
            <span className="truncate text-[0.8125rem] font-medium">
              {shownName}
            </span>
            <span className="num text-muted-foreground truncate text-[0.6875rem]">
              {host}/{slug || "…"}
            </span>
          </span>
        </div>
        <div className="flex flex-col gap-2.5 px-1">
          <span className="tag text-muted-foreground">{L.previewProjects}</span>
          {project && (
            <span className="flex items-center gap-2">
              <ProjectGlyph projectKey={project.key || "?"} />
              <span className="truncate text-[0.8125rem]">
                {project.name.trim() || project.key}
              </span>
              <span className="num text-muted-foreground ms-auto text-[0.625rem]">
                {project.key}
              </span>
            </span>
          )}
          {(project ? [20, 24, 16] : [28, 20, 24, 16]).map((w) => (
            <span key={w} className="flex items-center gap-2">
              <span className="bg-foreground/10 size-4 rounded-[4px]" />
              <span
                className="bg-foreground/8 h-2.5 rounded-full"
                style={{ width: `${w * 4}px` }}
              />
            </span>
          ))}
        </div>
        {people.length > 0 && (
          <div className="flex flex-col gap-2 px-1">
            <span className="tag text-muted-foreground">{L.previewPeople}</span>
            <span className="flex flex-wrap gap-1.5">
              {people.map((handle) => (
                <span
                  key={handle}
                  className="num bg-foreground/8 rounded-md px-1.5 py-0.5 text-[0.6875rem]"
                >
                  @{handle}
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
      <span className="tag text-muted-foreground absolute right-4 bottom-3">
        {L.preview}
      </span>
    </div>
  );
}
