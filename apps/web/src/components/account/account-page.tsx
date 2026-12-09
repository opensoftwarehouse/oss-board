"use client";

import { Copy, KeyRound, Trash2 } from "lucide-react";
import { useState } from "react";
import { LimitMenu } from "@/components/limit-menu";
import { SettingsHeader } from "@/components/settings/settings-header";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { toastManager } from "@/components/ui/toast";
import { UserAvatar } from "@/components/user-avatar";
import { useLocale, useT } from "@/i18n/use-t";
import {
  useAccessTokens,
  useCreateAccessToken,
  useMe,
  useRevokeAccessToken,
} from "@/lib/api/hooks";
import { TOKEN_SCOPES, type TokenScope } from "@/lib/api/types";

/** Lifetimes offered for a new token, in days; null never expires. */
const EXPIRY_DAYS = [30, 90, 365, null] as const;
type ExpiryDays = (typeof EXPIRY_DAYS)[number];

export function AccountPage() {
  const t = useT();
  const L = t.components.account;
  const me = useMe();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl">
        <SettingsHeader title={L.title} lead={L.lead} />
        <section className="flex items-center gap-4 px-4 py-8 sm:px-8">
          {me.data ? (
            <>
              {me.data.avatarUrl ? (
                <Avatar className="size-14">
                  {/* the GitHub host needs no referrer to serve an avatar */}
                  <AvatarImage
                    src={me.data.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                  />
                </Avatar>
              ) : (
                <UserAvatar user={me.data} className="size-14 text-base" />
              )}
              <div className="grid leading-tight">
                <span className="text-lg font-medium">{me.data.name}</span>
                <span className="num text-muted-foreground text-[0.8125rem]">
                  @{me.data.handle}
                </span>
              </div>
            </>
          ) : (
            <Skeleton className="h-14 w-60" />
          )}
        </section>
        <AccessTokens />
      </div>
    </div>
  );
}

function AccessTokens() {
  const t = useT();
  const L = t.components.account.tokens;
  const locale = useLocale();
  const tokens = useAccessTokens();
  const create = useCreateAccessToken();
  const revoke = useRevokeAccessToken();

  const [name, setName] = useState("");
  const [scope, setScope] = useState<TokenScope>("read");
  const [days, setDays] = useState<ExpiryDays>(90);
  const [secret, setSecret] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const date = (iso: string) =>
    new Date(iso).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  const submit = () => {
    if (create.isPending) return;
    setFormError(null);
    create.mutate(
      {
        name: name.trim(),
        scope,
        expiresAt:
          days === null
            ? null
            : new Date(Date.now() + days * 86_400_000).toISOString(),
      },
      {
        onSuccess: (created) => {
          setSecret(created.secret);
          setName("");
        },
        onError: () => setFormError(L.failed),
      },
    );
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toastManager.add({ title: L.copied });
    } catch {
      // permission denied or no clipboard: the field is still selectable
      toastManager.add({ type: "error", title: L.copyFailed });
    }
  };

  return (
    <section className="border-t px-4 py-8 sm:px-8">
      <h2 className="text-[0.9375rem] font-medium">{L.title}</h2>
      <p className="text-muted-foreground mt-1 mb-5 text-[0.8125rem]">
        {L.lead}
      </p>

      {secret ? (
        <div
          className="bg-foreground/4 mb-6 flex flex-col gap-3 p-4"
          data-testid="new-token"
        >
          <div>
            <h3 className="font-medium">{L.secretTitle}</h3>
            <p className="text-muted-foreground text-[0.8125rem]">
              {L.secretLead}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value={secret}
              aria-label={L.secretTitle}
              className="font-mono"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button
              variant="outline"
              size="icon"
              aria-label={L.copy}
              onClick={() => copy(secret)}
            >
              <Copy />
            </Button>
          </div>
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => {
              setSecret(null);
              // the mutation keeps its last result; drop the secret there too
              create.reset();
            }}
          >
            {L.done}
          </Button>
        </div>
      ) : (
        <Form
          onFormSubmit={submit}
          className="mb-6 flex-row flex-wrap items-end gap-2"
        >
          <Field name="name" className="w-56">
            <FieldLabel>{L.name}</FieldLabel>
            <Input
              required
              maxLength={80}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <FieldError />
          </Field>
          <fieldset className="flex w-fit rounded-lg p-0.5 shadow-[inset_0_0_0_1px_var(--border)]">
            <legend className="sr-only">{L.scope}</legend>
            {TOKEN_SCOPES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                onClick={() => setScope(s)}
                className="label text-muted-foreground aria-pressed:bg-foreground/10 aria-pressed:text-foreground h-8 rounded-md px-3"
              >
                {L[s]}
              </button>
            ))}
          </fieldset>
          <LimitMenu
            label={L.expiry}
            value={days}
            options={EXPIRY_DAYS}
            optionLabel={(n) =>
              n === null ? L.never : L.days({ n: String(n) })
            }
            onChange={setDays}
          />
          <Button type="submit" loading={create.isPending}>
            <KeyRound />
            {L.create}
          </Button>
          {formError && (
            <p
              role="alert"
              className="text-destructive-foreground w-full text-[0.8125rem]"
            >
              {formError}
            </p>
          )}
        </Form>
      )}

      {tokens.isPending ? (
        <Skeleton className="h-10 w-full" />
      ) : tokens.data?.length === 0 ? (
        <p className="text-muted-foreground text-[0.8125rem]">{L.none}</p>
      ) : (
        <ul className="divide-y border-y" data-testid="tokens">
          {tokens.data?.map((token) => (
            <li key={token.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">
                {token.name}
              </span>
              <span className="text-muted-foreground text-[0.75rem] tabular-nums">
                {[
                  L.created({ date: date(token.createdAt) }),
                  token.expiresAt
                    ? L.until({ date: date(token.expiresAt) })
                    : L.never,
                  token.lastUsedAt
                    ? L.lastUsed({ date: date(token.lastUsedAt) })
                    : L.neverUsed,
                ].join(" · ")}
              </span>
              <span className="label text-muted-foreground">
                {L[token.scope]}
              </span>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={L.revoke({ name: token.name })}
                onClick={() => revoke.mutate(token.id)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
