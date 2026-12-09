"use client";

import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { ProjectFields } from "@/components/project-fields";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { useT } from "@/i18n/use-t";
import { ApiError } from "@/lib/api/client";
import { useCreateProject } from "@/lib/api/hooks";
import type { Project } from "@/lib/api/types";

/** Step 2: the first project, so the board is not empty on arrival. */
export function ProjectStep({
  workspaceId,
  name,
  projectKey,
  onName,
  onKey,
  onCreated,
}: {
  workspaceId: string;
  name: string;
  projectKey: string;
  onName: (name: string) => void;
  onKey: (key: string) => void;
  onCreated: (project: Project) => void;
}) {
  const t = useT();
  const L = t.components.shell.newProject;
  const create = useCreateProject(workspaceId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    if (create.isPending) return;
    setFormError(null);
    create.mutate(
      { name: name.trim(), key: projectKey.toUpperCase() },
      {
        onSuccess: onCreated,
        onError: (error) => {
          if (error instanceof ApiError && error.code === "taken") {
            setErrors({ key: L.taken });
          } else {
            setFormError(L.failed);
          }
        },
      },
    );
  };

  return (
    <Form errors={errors} onFormSubmit={submit} className="gap-6">
      <ProjectFields
        size="lg"
        name={name}
        projectKey={projectKey}
        onName={onName}
        onKey={onKey}
      />
      {formError && (
        <p
          role="alert"
          className="text-destructive-foreground text-[0.8125rem]"
        >
          {formError}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        loading={create.isPending}
        className="mt-2 w-full"
      >
        {t.components.onboarding.firstProject.next}
        <ArrowRight />
      </Button>
    </Form>
  );
}
