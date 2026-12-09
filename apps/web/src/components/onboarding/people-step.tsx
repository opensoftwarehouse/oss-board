"use client";

import { ArrowRight, AtSign, Copy, Link2 } from "lucide-react";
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
import { toastManager } from "@/components/ui/toast";
import { useT } from "@/i18n/use-t";
import { useCreateInvite } from "@/lib/api/hooks";

/**
 * GitHub's rule for a login (letters, digits, dashes, up to 39), with an
 * optional leading @: people paste handles that way, and it is stripped.
 */
const HANDLE_PATTERN = "@?[A-Za-z0-9](?:[A-Za-z0-9\\-]{0,38})";

/**
 * Step 3: invite people, or skip. Every invite is created as a member; roles
 * are changed later in Members, where the rules for them are explained.
 */
export function PeopleStep({
  workspaceId,
  invited,
  onInvited,
  onFinish,
}: {
  workspaceId: string;
  invited: string[];
  onInvited: (handle: string) => void;
  onFinish: () => void;
}) {
  const t = useT();
  const L = t.components.onboarding.people;
  const create = useCreateInvite(workspaceId);
  const [kind, setKind] = useState<"github" | "link">("github");
  const [handle, setHandle] = useState("");
  const [link, setLink] = useState<string | null>(null);

  const invite = () => {
    const clean = handle.trim().replace(/^@/, "");
    if (create.isPending || !clean) return;
    create.mutate(
      { kind: "github", role: "member", githubHandle: clean },
      {
        onSuccess: () => {
          onInvited(clean);
          setHandle("");
        },
      },
    );
  };

  const makeLink = () =>
    create.mutate(
      { kind: "link", role: "member" },
      {
        onSuccess: (created) =>
          setLink(`${window.location.origin}/invite/${created.token}`),
      },
    );

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toastManager.add({ title: t.lib.toast.linkCopied });
    } catch {
      // permission denied or no clipboard: the field is still selectable
      toastManager.add({ title: value });
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="bg-foreground/5 flex w-fit rounded-lg p-0.5">
        <legend className="sr-only">{L.title}</legend>
        {(["github", "link"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className="tag text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground flex h-8 items-center gap-1.5 rounded-md px-3 transition-colors duration-150"
          >
            {k === "github" ? (
              <AtSign className="size-3.5" />
            ) : (
              <Link2 className="size-3.5" />
            )}
            {L[k]}
          </button>
        ))}
      </fieldset>

      {kind === "github" ? (
        <Form onFormSubmit={invite} className="gap-3">
          <Field name="handle">
            <FieldLabel className="tag text-muted-foreground">
              {L.handle}
            </FieldLabel>
            <div className="flex w-full gap-2">
              {/* not required: it empties after each invite, and inviting
                  nobody is a valid way through this step */}
              <Input
                autoFocus
                size="lg"
                start={<AtSign />}
                pattern={HANDLE_PATTERN}
                maxLength={40}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                placeholder={L.handlePlaceholder}
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
              <Button
                type="submit"
                size="lg"
                variant="outline"
                loading={create.isPending}
              >
                {L.send}
              </Button>
            </div>
            <FieldError />
          </Field>
          {invited.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="status">
              <span className="tag text-muted-foreground me-1">{L.sent}</span>
              {invited.map((h) => (
                <span
                  key={h}
                  className="num bg-foreground/8 rounded-md px-1.5 py-0.5 text-[0.75rem]"
                >
                  @{h}
                </span>
              ))}
            </div>
          )}
        </Form>
      ) : link ? (
        <Field>
          <FieldLabel className="tag text-muted-foreground">
            {L.linkLabel}
          </FieldLabel>
          <div className="flex w-full gap-2">
            <Input
              readOnly
              size="lg"
              className="font-mono"
              value={link}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button
              size="icon-lg"
              variant="outline"
              aria-label={L.copy}
              onClick={() => copy(link)}
            >
              <Copy />
            </Button>
          </div>
          <FieldDescription>{L.linkHint}</FieldDescription>
        </Field>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <Button
            size="lg"
            variant="outline"
            loading={create.isPending}
            onClick={makeLink}
          >
            <Link2 />
            {L.makeLink}
          </Button>
          <p className="text-muted-foreground text-xs">{L.linkHint}</p>
        </div>
      )}

      <Button size="lg" className="mt-2 w-full" onClick={onFinish}>
        {invited.length > 0 || link ? L.finish : L.skip}
        <ArrowRight />
      </Button>
    </div>
  );
}
