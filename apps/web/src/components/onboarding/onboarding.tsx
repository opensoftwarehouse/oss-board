"use client";

import { FolderKanban, LayoutGrid, UserPlus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/use-t";
import { useProjects, useWorkspaces } from "@/lib/api/hooks";
import { keyFrom } from "@/lib/project-key";
import { slugify } from "@/lib/slug";
import { PeopleStep } from "./people-step";
import { ProjectStep } from "./project-step";
import { StepProgress } from "./step-progress";
import { WorkspacePreview } from "./workspace-preview";
import { WorkspaceStep } from "./workspace-step";

/**
 * Setup after the first sign-in: workspace, first project, people. The step
 * lives in the URL (?step=project&ws=…) so a reload resumes it. Moving on
 * replaces the entry: each step already saved its work, and Back into a
 * finished step would offer to create the workspace a second time.
 */
export function Onboarding() {
  const t = useT();
  const L = t.components.onboarding;
  const router = useRouter();
  const params = useSearchParams();

  const wsSlug = params.get("ws");
  const projectSlug = params.get("project");
  const workspaces = useWorkspaces();
  const workspace = wsSlug
    ? workspaces.data?.find((w) => w.slug === wsSlug)
    : undefined;
  const projects = useProjects(workspace?.id);
  const project = projectSlug
    ? projects.data?.find((p) => p.slug === projectSlug)
    : undefined;

  // a later step needs the workspace it belongs to; without it, start over
  const asked = params.get("step");
  const step = !workspace
    ? 0
    : asked === "people" && project
      ? 2
      : asked === "project" || asked === "people"
        ? 1
        : 0;

  // drafts live here so the preview can follow every keystroke
  const [wsName, setWsName] = useState("");
  const [slugTyped, setSlugTyped] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [keyTyped, setKeyTyped] = useState<string | null>(null);
  const [invited, setInvited] = useState<string[]>([]);

  const shownSlug = slugTyped ?? slugify(wsName);
  const shownKey = keyTyped ?? keyFrom(projectName);

  const go = (query: string) => router.replace(`/new?${query}`);

  // resuming a later step: wait for the workspace instead of flashing step 1
  if (wsSlug && workspaces.isPending) {
    return <Skeleton className="h-96 w-full max-w-md" />;
  }

  const copy = [L.newWorkspace, L.firstProject, L.people][step];

  return (
    <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
      {/* as tall as the tallest step: the page is centred, so a shorter step
          would move the progress bar between steps */}
      <div className="lg:min-h-[34rem]">
        <StepProgress
          current={step}
          labels={L.steps}
          steps={[
            { label: L.steps.workspace, icon: LayoutGrid },
            { label: L.steps.project, icon: FolderKanban },
            { label: L.steps.people, icon: UserPlus },
          ]}
        />
        <div className="mb-10">
          <h1 className="display text-5xl">{copy.title}</h1>
          <p className="text-muted-foreground mt-4 max-w-[44ch] text-[1.0625rem] leading-relaxed">
            {copy.lead}
          </p>
        </div>

        {step === 0 && (
          <WorkspaceStep
            name={wsName}
            slug={shownSlug}
            onName={setWsName}
            onSlug={setSlugTyped}
            onCreated={(w) =>
              go(`step=project&ws=${encodeURIComponent(w.slug)}`)
            }
          />
        )}
        {step === 1 && workspace && (
          <ProjectStep
            workspaceId={workspace.id}
            name={projectName}
            projectKey={shownKey}
            onName={setProjectName}
            onKey={setKeyTyped}
            onCreated={(p) =>
              go(
                `step=people&ws=${encodeURIComponent(workspace.slug)}&project=${encodeURIComponent(p.slug)}`,
              )
            }
          />
        )}
        {step === 2 && workspace && project && (
          <PeopleStep
            workspaceId={workspace.id}
            invited={invited}
            onInvited={(h) =>
              setInvited((list) => (list.includes(h) ? list : [...list, h]))
            }
            onFinish={() => router.push(`/${workspace.slug}/${project.slug}`)}
          />
        )}
      </div>
      <WorkspacePreview
        name={workspace?.name ?? wsName}
        slug={workspace?.slug ?? shownSlug}
        project={
          project
            ? { name: project.name, key: project.key }
            : step === 1 && (projectName || shownKey)
              ? { name: projectName, key: shownKey }
              : undefined
        }
        people={invited}
      />
    </div>
  );
}
