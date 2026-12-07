"use client";

import { ChevronsUpDown, LogOut, Menu, Search, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { Logo } from "@/components/logo";
import {
  CommandPalette,
  ShortcutsSheet,
} from "@/components/palette/command-palette";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Menu as DropdownMenu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
} from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import type { Locale } from "@/i18n/generated";
import { useT } from "@/i18n/use-t";
import { useMe, useProjects, useWorkspaces } from "@/lib/api/hooks";
import { resolveShortcut } from "@/lib/board/shortcuts";
import { useRealtimeSync } from "@/lib/realtime/sync";
import { topics } from "@/lib/realtime/types";
import { cn } from "@/lib/utils";

const navItem =
  "relative flex h-8 items-center gap-2 px-3 text-[0.8125rem] text-muted-foreground hover:bg-foreground/5 hover:text-foreground aria-[current=page]:bg-foreground/6 aria-[current=page]:text-foreground aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-1.5 aria-[current=page]:before:left-0 aria-[current=page]:before:w-0.5 aria-[current=page]:before:bg-[var(--brand)]";

export function AppShell({
  workspaceSlug,
  locale,
  children,
}: {
  workspaceSlug: string;
  locale: Locale;
  children: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const workspaces = useWorkspaces();
  const workspace = workspaces.data?.find((w) => w.slug === workspaceSlug);
  const projects = useProjects(workspace?.id);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  const segments = pathname.split("/").filter(Boolean);
  const currentProject =
    segments[0] === workspaceSlug && segments[1] && segments[1] !== "settings"
      ? segments[1]
      : undefined;

  useRealtimeSync(
    workspace
      ? [
          topics.workspace(workspace.id),
          ...(projects.data ?? []).map((p) => topics.project(p.id)),
        ]
      : [],
  );

  // Palette and shortcut sheet are global; the board handles its own keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = resolveShortcut(e);
      if (action?.type === "palette") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (action?.type === "help") {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Close the mobile drawer on navigation
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname is the trigger
  useEffect(() => setNavOpen(false), [pathname]);

  const newTask = useCallback(() => {
    const slug = currentProject ?? projects.data?.[0]?.slug;
    if (slug) router.push(`/${workspaceSlug}/${slug}?new=1`);
  }, [currentProject, projects.data, router, workspaceSlug]);

  if (workspaces.isError) {
    return (
      <Fallback
        title={t.components.shell.error.title}
        action={
          <Button onClick={() => workspaces.refetch()}>
            {t.components.shell.error.retry}
          </Button>
        }
      />
    );
  }
  if (workspaces.isSuccess && !workspace) {
    return (
      <Fallback
        title={t.components.shell.notFound.title}
        description={t.components.shell.notFound.description}
        action={
          <Button render={<Link href="/login" />}>
            {t.components.shell.notFound.back}
          </Button>
        }
      />
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1">
      {navOpen && (
        <button
          type="button"
          aria-label={t.components.shell.closeMenu}
          className="bg-background/70 fixed inset-0 z-30 md:hidden"
          onClick={() => setNavOpen(false)}
        />
      )}
      <aside
        className={cn(
          "bg-background ease-drawer fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 -translate-x-full flex-col border-r transition-transform duration-200 motion-reduce:transition-none md:static md:translate-x-0 md:transition-none",
          navOpen && "translate-x-0",
        )}
      >
        <div className="flex h-12 items-center justify-between border-b pr-1 pl-3">
          <Link href="/login" aria-label="OSS">
            <Logo animate={false} className="[--h:1.375rem]" />
          </Link>
          <Button
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            aria-label={t.components.shell.closeMenu}
            onClick={() => setNavOpen(false)}
          >
            <X />
          </Button>
        </div>

        <div className="border-b p-1.5">
          <DropdownMenu>
            <MenuTrigger
              className="hover:bg-foreground/5 flex h-9 w-full items-center gap-2 px-1.5 text-left"
              aria-label={t.components.shell.switchWorkspace}
              data-testid="workspace-switcher"
            >
              {workspace ? (
                <>
                  <span className="grid size-6 place-items-center bg-[var(--brand)] font-mono text-[0.6875rem] font-medium text-[var(--brand-foreground)]">
                    {workspace.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">
                    {workspace.name}
                  </span>
                </>
              ) : (
                <Skeleton className="h-4 w-28" />
              )}
              <ChevronsUpDown className="text-muted-foreground size-3.5" />
            </MenuTrigger>
            <MenuPopup align="start" className="min-w-52">
              {workspaces.data?.map((w) => (
                <MenuItem
                  key={w.id}
                  render={<Link href={`/${w.slug}`} />}
                  className={cn(w.id === workspace?.id && "bg-foreground/5")}
                >
                  <span className="bg-foreground/10 grid size-5 place-items-center font-mono text-[0.625rem]">
                    {w.name.slice(0, 1)}
                  </span>
                  {w.name}
                </MenuItem>
              ))}
            </MenuPopup>
          </DropdownMenu>
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className={cn(navItem, "w-full")}
          >
            <Search className="size-3.5" />
            <span className="flex-1 text-left">
              {t.components.shell.search}
            </span>
            <kbd className="label text-muted-foreground text-[0.625rem]">
              ⌘K
            </kbd>
          </button>

          <p className="label text-muted-foreground px-3 pt-4 pb-1 text-[0.625rem]">
            {t.components.shell.projects}
          </p>
          {projects.isPending
            ? [0, 1, 2].map((i) => (
                <div key={i} className="flex h-8 items-center px-3">
                  <Skeleton className="h-3.5 w-32" />
                </div>
              ))
            : projects.data?.map((p) => (
                <Link
                  key={p.id}
                  href={`/${workspaceSlug}/${p.slug}`}
                  className={navItem}
                  aria-current={currentProject === p.slug ? "page" : undefined}
                >
                  <span className="num text-muted-foreground w-8 text-[0.6875rem]">
                    {p.key}
                  </span>
                  <span className="truncate">{p.name}</span>
                </Link>
              ))}

          <p className="label text-muted-foreground px-3 pt-4 pb-1 text-[0.625rem]">
            {t.components.shell.workspace}
          </p>
          <Link
            href={`/${workspaceSlug}/settings/members`}
            className={navItem}
            aria-current={segments[1] === "settings" ? "page" : undefined}
          >
            <Users className="size-3.5" />
            {t.components.shell.members}
          </Link>
        </nav>

        <div className="flex items-center justify-between gap-1 border-t p-1.5">
          <div className="flex min-w-0 items-center gap-2 pl-1">
            {me.data ? (
              <>
                <UserAvatar user={me.data} />
                <span className="truncate text-[0.8125rem]">
                  {me.data.name}
                </span>
              </>
            ) : (
              <Skeleton className="h-4 w-20" />
            )}
          </div>
          <div className="flex shrink-0 items-center">
            <ThemeToggle labels={t.components.theme} className="size-8" />
            <Button
              variant="ghost"
              size="icon-sm"
              render={<Link href="/login" />}
              aria-label={t.components.shell.signOut}
            >
              <LogOut />
            </Button>
          </div>
        </div>
        <div className="flex justify-end border-t px-1.5 py-1">
          <LocaleToggle locale={locale} labels={t.components.language} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-11 items-center gap-2 border-b px-2 md:hidden">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.components.shell.openMenu}
            onClick={() => setNavOpen(true)}
          >
            <Menu />
          </Button>
          <Logo animate={false} className="[--h:1.25rem]" />
        </div>
        <main className="relative flex min-h-0 flex-1 flex-col">
          {children}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        workspaceSlug={workspaceSlug}
        projects={projects.data ?? []}
        locale={locale}
        onNewTask={newTask}
        onShowHelp={() => setHelpOpen(true)}
      />
      <ShortcutsSheet open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

function Fallback({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action: ReactNode;
}) {
  return (
    <div className="grid flex-1 place-items-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyTitle>{title}</EmptyTitle>
          {description && <EmptyDescription>{description}</EmptyDescription>}
        </EmptyHeader>
        {action}
      </Empty>
    </div>
  );
}
