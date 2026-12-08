"use client";

import { Copy, Link2, Trash2, X } from "lucide-react";
import { useState } from "react";
import { SettingsHeader } from "@/components/settings/settings-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toastManager } from "@/components/ui/toast";
import { UserAvatar } from "@/components/user-avatar";
import { useLocale, useT } from "@/i18n/use-t";
import {
  useCreateInvite,
  useInvites,
  useMe,
  useMembers,
  useRemoveMember,
  useRevokeInvite,
  useUpdateMemberRole,
  useWorkspaces,
} from "@/lib/api/hooks";
import { can } from "@/lib/api/permissions";
import {
  INVITE_DEFAULTS,
  INVITE_LIMITS,
  type Invite,
  ROLES,
  type Role,
} from "@/lib/api/types";
import { cn } from "@/lib/utils";

const INVITE_ROLES = ["admin", "member", "viewer"] as const;

export function MembersPage({ workspaceSlug }: { workspaceSlug: string }) {
  const t = useT();
  const workspace = useWorkspaces().data?.find((w) => w.slug === workspaceSlug);
  const workspaceId = workspace?.id ?? "";
  const members = useMembers(workspace?.id);
  const invites = useInvites(workspace?.id);
  const me = useMe();
  const updateRole = useUpdateMemberRole(workspaceId);
  const removeMember = useRemoveMember(workspaceId);

  const myRole = members.data?.find((m) => m.userId === me.data?.id)?.role;
  const assignable = myRole ? can.assignableRoles(myRole) : [];
  const locale = useLocale();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl">
        <SettingsHeader
          title={t.components.members.title}
          lead={t.components.members.lead}
        />

        {members.isError ? (
          <div className="flex items-center gap-4 border-b px-4 py-6 sm:px-8">
            <p>{t.components.members.error.title}</p>
            <Button variant="outline" onClick={() => members.refetch()}>
              {t.components.members.error.retry}
            </Button>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="label text-muted-foreground pl-4 sm:pl-8">
                  {t.components.members.table.name}
                </TableHead>
                <TableHead className="label text-muted-foreground">
                  {t.components.members.table.role}
                </TableHead>
                <TableHead className="label text-muted-foreground hidden sm:table-cell">
                  {t.components.members.table.joined}
                </TableHead>
                <TableHead className="w-12 pr-4 sm:pr-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.isPending
                ? [0, 1, 2].map((i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={4} className="px-4 py-3 sm:px-8">
                        <Skeleton className="h-5 w-48" />
                      </TableCell>
                    </TableRow>
                  ))
                : members.data.map((m) => {
                    const editable =
                      !!myRole && can.changeMember(myRole, m.role);
                    return (
                      <TableRow
                        key={m.id}
                        data-testid={`member-${m.user.handle}`}
                      >
                        <TableCell className="py-2.5 pl-4 sm:pl-8">
                          <div className="flex items-center gap-3">
                            <UserAvatar user={m.user} className="size-7" />
                            <div className="min-w-0">
                              <p className="truncate text-[0.8125rem] font-medium">
                                {m.user.name}
                                {m.userId === me.data?.id && (
                                  <span className="tag text-muted-foreground ml-2">
                                    {t.components.members.table.you}
                                  </span>
                                )}
                              </p>
                              <p className="num text-muted-foreground truncate text-[0.6875rem]">
                                @{m.user.handle}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Menu>
                            <MenuTrigger
                              disabled={!editable}
                              aria-label={`${t.components.members.table.role}: ${t.components.role[m.role]}`}
                              className={cn(
                                "label hover:bg-foreground/5 flex h-7 items-center rounded-md px-2.5 shadow-[inset_0_0_0_1px_var(--border)]",
                                !editable &&
                                  "shadow-none hover:bg-transparent disabled:opacity-100",
                              )}
                            >
                              {t.components.role[m.role]}
                            </MenuTrigger>
                            <MenuPopup align="start">
                              <MenuRadioGroup
                                value={m.role}
                                onValueChange={(role) =>
                                  updateRole.mutate({
                                    id: m.id,
                                    role: role as Role,
                                  })
                                }
                              >
                                {ROLES.filter((r) =>
                                  assignable.includes(r),
                                ).map((r) => (
                                  <MenuRadioItem key={r} value={r}>
                                    {t.components.role[r]}
                                  </MenuRadioItem>
                                ))}
                              </MenuRadioGroup>
                            </MenuPopup>
                          </Menu>
                        </TableCell>
                        <TableCell className="num text-muted-foreground hidden text-[0.75rem] sm:table-cell">
                          {new Date(m.joinedAt).toLocaleDateString(locale, {
                            month: "short",
                            year: "numeric",
                          })}
                        </TableCell>
                        <TableCell className="pr-4 text-right sm:pr-8">
                          {editable && m.role !== "owner" && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={t.components.members.table.remove({
                                name: m.user.name,
                              })}
                              onClick={() => removeMember.mutate(m.id)}
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
            </TableBody>
          </Table>
        )}

        <section className="border-t px-4 py-8 sm:px-8">
          <h2 className="mb-4 text-[0.9375rem] font-medium">
            {t.components.members.roles.title}
          </h2>
          <dl className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((role) => (
              <div
                key={role}
                className="bg-card rounded-xl p-4 shadow-[inset_0_0_0_1px_var(--border)]"
              >
                <dt className="text-[0.8125rem] font-medium">
                  {t.components.role[role]}
                </dt>
                <dd className="text-muted-foreground mt-1.5 text-[0.8125rem]">
                  {t.components.members.roles[role]}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <InviteSection
          workspaceId={workspaceId}
          canInvite={!!myRole && can.manageMembers(myRole)}
          invites={invites.data ?? []}
        />
      </div>
    </div>
  );
}

type Hours = (typeof INVITE_LIMITS.expiresInHours)[number];
type MaxUses = (typeof INVITE_LIMITS.maxUses)[number];

/** A menu of fixed options, styled like the role menu next to it. */
function LimitMenu<T extends number | null>({
  label,
  value,
  options,
  optionLabel,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  optionLabel: (option: T) => string;
  onChange: (next: T) => void;
}) {
  // Radio values are strings; null travels as "none"
  const key = (option: T) => String(option ?? "none");
  return (
    <Menu>
      <MenuTrigger
        className="hover:bg-foreground/5 flex h-9 items-center rounded-lg px-3 text-[0.8125rem] font-medium shadow-[inset_0_0_0_1px_var(--border)]"
        aria-label={`${label}: ${optionLabel(value)}`}
      >
        {optionLabel(value)}
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup
          value={key(value)}
          onValueChange={(next) =>
            onChange(options.find((o) => key(o) === next) as T)
          }
        >
          {options.map((option) => (
            <MenuRadioItem key={key(option)} value={key(option)}>
              {optionLabel(option)}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

function InviteSection({
  workspaceId,
  canInvite,
  invites,
}: {
  workspaceId: string;
  canInvite: boolean;
  invites: Invite[];
}) {
  const t = useT();
  const create = useCreateInvite(workspaceId);
  const revoke = useRevokeInvite(workspaceId);
  const [kind, setKind] = useState<Invite["kind"]>("link");
  const [role, setRole] = useState<Invite["role"]>("member");
  const [handle, setHandle] = useState("");
  const [hours, setHours] = useState<Hours>(INVITE_DEFAULTS.expiresInHours);
  const [maxUses, setMaxUses] = useState<MaxUses>(INVITE_DEFAULTS.maxUses);
  const locale = useLocale();
  const hoursLabel = (h: Hours) =>
    h === null
      ? t.components.members.invite.expiresIn.never
      : t.components.members.invite.expiresIn[`h${h}`];
  const usesLabel = (n: MaxUses) =>
    n === null
      ? t.components.members.invite.maxUses.none
      : t.components.members.invite.maxUses[`n${n}`];
  const limits = (invite: Invite) => {
    const uses = String(invite.uses);
    const parts = [
      invite.maxUses === null
        ? t.components.members.invite.used({ uses })
        : t.components.members.invite.usedOf({
            uses,
            max: String(invite.maxUses),
          }),
    ];
    if (invite.expiresAt) {
      const date = new Date(invite.expiresAt).toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
      });
      parts.push(t.components.members.invite.until({ date }));
    }
    return parts.join(" · ");
  };

  const copy = async (invite: Invite) => {
    const url = `${window.location.origin}/invite/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      toastManager.add({ title: t.lib.toast.linkCopied });
    } catch {
      toastManager.add({ title: url });
    }
  };

  return (
    <section className="border-t px-4 py-8 sm:px-8">
      <h2 className="mb-4 text-[0.9375rem] font-medium">
        {t.components.members.invite.title}
      </h2>
      {!canInvite ? (
        <p className="text-muted-foreground text-[0.8125rem]">
          {t.components.members.invite.onlyAdmins}
        </p>
      ) : (
        <>
          <div className="mb-4 flex w-fit rounded-lg p-0.5 shadow-[inset_0_0_0_1px_var(--border)]">
            {(["link", "github"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                className="label text-muted-foreground aria-pressed:bg-foreground/10 aria-pressed:text-foreground h-7 rounded-md px-3"
              >
                {t.components.members.invite[k]}
              </button>
            ))}
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate(
                {
                  kind,
                  role,
                  githubHandle: kind === "github" ? handle : undefined,
                  ...(kind === "link" && { expiresInHours: hours, maxUses }),
                },
                { onSuccess: () => setHandle("") },
              );
            }}
          >
            {kind === "github" && (
              <Input
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder={t.components.members.invite.handle}
                aria-label={t.components.members.invite.handle}
                className="w-56"
                required
              />
            )}
            <Menu>
              <MenuTrigger
                className="hover:bg-foreground/5 flex h-9 items-center rounded-lg px-3 text-[0.8125rem] font-medium shadow-[inset_0_0_0_1px_var(--border)]"
                aria-label={t.components.members.invite.role}
              >
                {t.components.role[role]}
              </MenuTrigger>
              <MenuPopup align="start">
                <MenuRadioGroup
                  value={role}
                  onValueChange={(next) => setRole(next as Invite["role"])}
                >
                  {INVITE_ROLES.map((r) => (
                    <MenuRadioItem key={r} value={r}>
                      {t.components.role[r]}
                    </MenuRadioItem>
                  ))}
                </MenuRadioGroup>
              </MenuPopup>
            </Menu>
            {kind === "link" && (
              <>
                <LimitMenu
                  label={t.components.members.invite.expiry}
                  value={hours}
                  options={INVITE_LIMITS.expiresInHours}
                  optionLabel={hoursLabel}
                  onChange={setHours}
                />
                <LimitMenu
                  label={t.components.members.invite.limit}
                  value={maxUses}
                  options={INVITE_LIMITS.maxUses}
                  optionLabel={usesLabel}
                  onChange={setMaxUses}
                />
              </>
            )}
            <button
              type="submit"
              className="btn btn-primary h-9 px-4 text-[0.8125rem]"
            >
              {kind === "link" ? (
                <>
                  <Link2 className="size-3.5" />
                  {t.components.members.invite.createLink}
                </>
              ) : (
                t.components.members.invite.send
              )}
            </button>
          </form>
        </>
      )}

      <h3 className="label text-muted-foreground mt-8 mb-2">
        {t.components.members.invite.pending}
      </h3>
      {invites.length === 0 ? (
        <p className="text-muted-foreground text-[0.8125rem]">
          {t.components.members.invite.none}
        </p>
      ) : (
        <ul className="divide-y border-y" data-testid="invites">
          {invites.map((invite) => (
            <li key={invite.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[0.8125rem]">
                {invite.kind === "github"
                  ? `@${invite.githubHandle}`
                  : t.components.members.invite.anyone}
              </span>
              {invite.kind === "link" && (
                <span className="text-muted-foreground text-[0.75rem] tabular-nums">
                  {limits(invite)}
                </span>
              )}
              <span className="label text-muted-foreground">
                {t.components.role[invite.role]}
              </span>
              {invite.kind === "link" && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.components.members.invite.copy}
                  onClick={() => copy(invite)}
                >
                  <Copy />
                </Button>
              )}
              {canInvite && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.components.members.invite.revoke}
                  onClick={() => revoke.mutate(invite.id)}
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
