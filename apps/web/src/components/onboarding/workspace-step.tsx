"use client";

import { ArrowRight, LayoutGrid } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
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
import { useCreateWorkspace } from "@/lib/api/hooks";
import { TEXT_MAX, type Workspace } from "@/lib/api/types";
import { isSlug, SLUG_MAX, SLUG_PATTERN } from "@/lib/slug";

const noSubscribe = () => () => {};

/** Step 1: name and URL. Creating it here, not at the end, surfaces a taken URL right away. */
export function WorkspaceStep({
  name,
  slug,
  onName,
  onSlug,
  onCreated,
}: {
  name: string;
  /** shown slug: typed, or derived from the name */
  slug: string;
  onName: (name: string) => void;
  onSlug: (slug: string) => void;
  onCreated: (workspace: Workspace) => void;
}) {
  const t = useT();
  const L = t.components.onboarding.newWorkspace;
  const create = useCreateWorkspace();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // the host only exists in the browser; the server renders without it
  const host = useSyncExternalStore(
    noSubscribe,
    () => `${window.location.host}/`,
    () => "/",
  );

  const submit = () => {
    // Enter in a field still submits while the button shows its spinner
    if (create.isPending) return;
    setFormError(null);
    create.mutate(
      { name: name.trim(), slug },
      {
        onSuccess: onCreated,
        onError: (error) => {
          if (error instanceof ApiError && error.code === "taken") {
            setErrors({ slug: L.taken });
          } else if (error instanceof ApiError && error.status === 403) {
            setFormError(L.forbidden);
          } else {
            setFormError(L.failed);
          }
        },
      },
    );
  };

  return (
    <Form errors={errors} onFormSubmit={submit} className="gap-6">
      <Field name="name">
        <FieldLabel className="tag text-muted-foreground">{L.name}</FieldLabel>
        <Input
          required
          autoFocus
          size="lg"
          autoComplete="organization"
          enterKeyHint="next"
          maxLength={TEXT_MAX.name}
          start={<LayoutGrid />}
          placeholder={L.namePlaceholder}
          value={name}
          onChange={(e) => onName(e.target.value)}
        />
        <FieldError />
      </Field>

      <Field
        name="slug"
        validate={(value) =>
          typeof value === "string" && value && !isSlug(value)
            ? L.slugInvalid
            : null
        }
      >
        <FieldLabel className="tag text-muted-foreground">{L.slug}</FieldLabel>
        <Input
          required
          size="lg"
          className="font-mono"
          start={<span className="num text-[0.8125rem]">{host}</span>}
          pattern={SLUG_PATTERN}
          maxLength={SLUG_MAX}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          placeholder={L.slugPlaceholder}
          value={slug}
          onChange={(e) => onSlug(e.target.value)}
        />
        <FieldDescription>{L.slugHint}</FieldDescription>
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

      <Button
        type="submit"
        size="lg"
        loading={create.isPending}
        className="mt-2 w-full"
      >
        {L.create}
        <ArrowRight />
      </Button>
    </Form>
  );
}
