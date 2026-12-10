"use client";

import { FolderKanban } from "lucide-react";
import { ProjectGlyph } from "@/components/project-glyph";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/use-t";
import { TEXT_MAX } from "@/lib/api/types";
import { KEY_PATTERN } from "@/lib/project-key";

const KEY_RE = new RegExp(`^${KEY_PATTERN}$`);

/**
 * A project's name and task key, with what its first task will be called.
 * Shared by the sidebar dialog and onboarding; the caller owns the state,
 * the <Form> and what happens on submit.
 */
export function ProjectFields({
  name,
  projectKey,
  onName,
  onKey,
  size,
}: {
  name: string;
  /** shown key: typed, or suggested from the name */
  projectKey: string;
  onName: (name: string) => void;
  onKey: (key: string) => void;
  size?: "default" | "lg";
}) {
  const t = useT();
  const L = t.components.shell.newProject;
  return (
    <>
      <Field name="name">
        <FieldLabel className="tag text-muted-foreground">{L.name}</FieldLabel>
        <Input
          required
          autoFocus
          size={size}
          maxLength={TEXT_MAX.name}
          enterKeyHint="next"
          start={<FolderKanban />}
          placeholder={L.namePlaceholder}
          value={name}
          onChange={(e) => onName(e.target.value)}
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
        <FieldLabel className="tag text-muted-foreground">{L.key}</FieldLabel>
        <div className="flex w-full items-center gap-3">
          <div className="w-32 shrink-0">
            <Input
              required
              size={size}
              pattern={KEY_PATTERN}
              maxLength={10}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="done"
              className="font-mono uppercase"
              placeholder={L.keyPlaceholder}
              value={projectKey}
              onChange={(e) => onKey(e.target.value.toUpperCase())}
            />
          </div>
          <FieldDescription>{L.keyHint}</FieldDescription>
        </div>
        <FieldError />
      </Field>

      {/* what the sidebar and the first card will show; decorative */}
      <div
        aria-hidden
        className="bg-foreground/4 flex items-center gap-3 rounded-xl px-3 py-2.5"
      >
        <ProjectGlyph projectKey={projectKey || "?"} />
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">
          {name.trim() || L.previewName}
        </span>
        <span className="tag text-muted-foreground">{L.preview}</span>
        <span className="num bg-foreground/8 rounded-md px-1.5 py-0.5 text-[0.6875rem]">
          {(projectKey || "KEY").toUpperCase()}-1
        </span>
      </div>
    </>
  );
}
