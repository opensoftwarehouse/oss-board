"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { isSlug, SLUG_MAX, SLUG_PATTERN, slugify } from "@/lib/slug";

export function NewWorkspaceForm() {
  const t = useT();
  const L = t.components.onboarding.newWorkspace;
  const router = useRouter();
  const create = useCreateWorkspace();

  const [name, setName] = useState("");
  // follows the name until someone types a slug of their own
  const [slug, setSlug] = useState<string | null>(null);
  const shownSlug = slug ?? slugify(name);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    // Enter in a field still submits while the button shows its spinner
    if (create.isPending) return;
    setFormError(null);
    create.mutate(
      { name: name.trim(), slug: shownSlug },
      {
        onSuccess: (workspace) => router.push(`/${workspace.slug}`),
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
    <Form errors={errors} onFormSubmit={submit}>
      <Field name="name">
        <FieldLabel>{L.name}</FieldLabel>
        <Input
          required
          autoFocus
          autoComplete="organization"
          enterKeyHint="next"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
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
        <FieldLabel>{L.slug}</FieldLabel>
        <Input
          required
          pattern={SLUG_PATTERN}
          maxLength={SLUG_MAX}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          value={shownSlug}
          onChange={(e) => setSlug(e.target.value)}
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

      <Button type="submit" loading={create.isPending} className="self-start">
        {L.create}
      </Button>
    </Form>
  );
}
