"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProjectFields } from "@/components/project-fields";
import { DitherScene } from "@/components/scene/dither-scene";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { useT } from "@/i18n/use-t";
import { ApiError } from "@/lib/api/client";
import { useCreateProject } from "@/lib/api/hooks";
import { keyFrom } from "@/lib/project-key";

/** Admins and owners create projects; the caller decides who sees the trigger. */
export function NewProjectDialog({
  workspaceId,
  workspaceSlug,
  open,
  onOpenChange,
}: {
  workspaceId: string;
  workspaceSlug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const L = t.components.shell.newProject;
  const router = useRouter();
  const create = useCreateProject(workspaceId);

  const [name, setName] = useState("");
  // follows the name until someone types a key of their own
  const [key, setKey] = useState<string | null>(null);
  const shownKey = key ?? keyFrom(name);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const reset = () => {
    setName("");
    setKey(null);
    setErrors({});
    setFormError(null);
    create.reset();
  };

  const submit = () => {
    if (create.isPending) return;
    setFormError(null);
    create.mutate(
      { name: name.trim(), key: shownKey.toUpperCase() },
      {
        onSuccess: (project) => {
          onOpenChange(false);
          router.push(`/${workspaceSlug}/${project.slug}`);
        },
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
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      // clear once closed, so the fields do not empty during the exit fade
      onOpenChangeComplete={(isOpen) => !isOpen && reset()}
    >
      <DialogPopup className="overflow-hidden">
        <Form errors={errors} onFormSubmit={submit} className="gap-0">
          <DialogHeader className="relative shrink-0 overflow-hidden border-b pt-8">
            {/* the settings pages' living field, so the dialog reads as the app's */}
            <DitherScene
              className="settings-head__field"
              scenes={["topo", "signal"]}
              cell={3}
              fps={8}
              mask="none"
            />
            <DialogTitle className="display relative text-3xl font-medium">
              {L.title}
            </DialogTitle>
            <DialogDescription className="relative">{L.lead}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-5 pt-6!">
            <ProjectFields
              name={name}
              projectKey={shownKey}
              onName={setName}
              onKey={setKey}
            />

            {formError && (
              <p
                role="alert"
                className="text-destructive-foreground text-[0.8125rem]"
              >
                {formError}
              </p>
            )}
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>
              {L.cancel}
            </DialogClose>
            <Button type="submit" loading={create.isPending}>
              {L.create}
              <ArrowRight />
            </Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  );
}
