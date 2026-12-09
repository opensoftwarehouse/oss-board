"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/use-t";
import { ApiError } from "@/lib/api/client";
import { useCreateProject } from "@/lib/api/hooks";
import { KEY_PATTERN, keyFrom } from "@/lib/project-key";

const KEY_RE = new RegExp(`^${KEY_PATTERN}$`);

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
      <DialogPopup>
        <Form errors={errors} onFormSubmit={submit} className="gap-0">
          <DialogHeader>
            <DialogTitle>{L.title}</DialogTitle>
            <DialogDescription>{L.lead}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-5">
            <Field name="name">
              <FieldLabel>{L.name}</FieldLabel>
              <Input
                required
                autoFocus
                maxLength={80}
                enterKeyHint="next"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <FieldError />
            </Field>
            <Field
              name="key"
              validate={(value) =>
                typeof value === "string" && value && !KEY_RE.test(value)
                  ? L.keyHint
                  : null
              }
            >
              <FieldLabel>{L.key}</FieldLabel>
              <Input
                required
                pattern={KEY_PATTERN}
                maxLength={10}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="done"
                className="font-mono uppercase"
                value={shownKey}
                onChange={(e) => setKey(e.target.value.toUpperCase())}
              />
              <FieldDescription>{L.keyHint}</FieldDescription>
              <FieldError />
            </Field>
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
            </Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  );
}
