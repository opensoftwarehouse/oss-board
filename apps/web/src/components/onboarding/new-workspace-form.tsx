"use client";

import { ArrowRight } from "lucide-react";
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
import { WorkspacePreview } from "./workspace-preview";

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
    <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-16">
      <div>
        <div className="mb-10">
          <h1 className="display text-5xl">{L.title}</h1>
          <p className="text-muted-foreground mt-4 max-w-[44ch] text-[1.0625rem] leading-relaxed">
            {L.lead}
          </p>
        </div>
        <Form errors={errors} onFormSubmit={submit} className="gap-6">
          <Field name="name">
            <FieldLabel className="tag text-muted-foreground">
              {L.name}
            </FieldLabel>
            <Input
              required
              autoFocus
              size="lg"
              autoComplete="organization"
              enterKeyHint="next"
              maxLength={80}
              placeholder={L.namePlaceholder}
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
            <FieldLabel className="tag text-muted-foreground">
              {L.slug}
            </FieldLabel>
            <Input
              required
              size="lg"
              className="font-mono"
              pattern={SLUG_PATTERN}
              maxLength={SLUG_MAX}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              placeholder={L.slugPlaceholder}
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

          <Button
            type="submit"
            size="lg"
            loading={create.isPending}
            className="mt-2 self-start"
          >
            {L.create}
            <ArrowRight />
          </Button>
        </Form>
      </div>
      <WorkspacePreview name={name} slug={shownSlug} />
    </div>
  );
}
