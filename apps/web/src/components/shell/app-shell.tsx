"use client";

import { ChevronsUpDown, Plus, Search, Tags, Users } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/logo";
import { ProjectGlyph } from "@/components/project-glyph";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import {
  Menu as DropdownMenu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
} from "@/components/ui/menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import type { Locale } from "@/i18n/generated";
import { useT } from "@/i18n/use-t";
import { useMe, useMembers, useProjects, useWorkspaces } from "@/lib/api/hooks";
import { can } from "@/lib/api/permissions";
import type { Workspace } from "@/lib/api/types";
import { resolveShortcut } from "@/lib/board/shortcuts";
import { whenIdle } from "@/lib/idle";
import { useRealtimeSync } from "@/lib/realtime/sync";
import { topics } from "@/lib/realtime/types";
import { cn } from "@/lib/utils";
import { NewProjectDialog } from "./new-project-dialog";
import { UserMenu } from "./user-menu";

// The palette and the shortcut sheet open from the keyboard, where any wait
// shows, so their code loads when the browser is idle after the first paint
// rather than with it. ssr: false gives each its own Suspense boundary: they
// are always mounted (closed), and without one the whole shell would wait
// for their code.
const loadPalette = () => import("@/components/palette/command-palette");
const CommandPalette = dynamic(
  () => loadPalette().then((m) => m.CommandPalette),
  { ssr: false },
);
const ShortcutsSheet = dynamic(
  () => loadPalette().then((m) => m.ShortcutsSheet),
  { ssr: false },
);

const settingsLinks = [
  { slug: "members", icon: Users },
  { slug: "labels", icon: Tags },
] as const;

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
  const members = useMembers(workspace?.id);
  const myRole = members.data?.find((m) => m.userId === me.data?.id)?.role;
  const canCreateProject = !!myRole && can.manageProjects(myRole);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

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

  useEffect(
    () =>
      whenIdle(() => {
        void loadPalette();
      }),
    [],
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
    <SidebarProvider className="h-svh min-h-0">
      <Sidebar variant="inset" label={t.components.shell.navigation}>
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              {(workspaces.data?.length ?? 0) < 2 ? (
                // one workspace: nothing to switch to, so no menu
                <div
                  className="flex h-12 items-center gap-2 px-2"
                  data-testid="workspace-switcher"
                >
                  {workspace ? (
                    <WorkspaceName workspace={workspace} />
                  ) : (
                    <Skeleton className="h-4 w-28" />
                  )}
                </div>
              ) : (
                <DropdownMenu>
                  <MenuTrigger
                    render={<SidebarMenuButton size="lg" />}
                    aria-label={t.components.shell.switchWorkspace}
                    data-testid="workspace-switcher"
                  >
                    {workspace ? (
                      <WorkspaceName workspace={workspace} />
                    ) : (
                      <Skeleton className="h-4 w-28" />
                    )}
                    <ChevronsUpDown className="text-muted-foreground size-3.5" />
                  </MenuTrigger>
                  <MenuPopup align="start" className="min-w-56">
                    {workspaces.data?.map((w) => (
                      <MenuItem
                        key={w.id}
                        render={<Link href={`/${w.slug}`} />}
                        className={cn(
                          w.id === workspace?.id && "bg-foreground/5",
                        )}
                      >
                        <span className="bg-foreground/10 grid size-5 place-items-center rounded-md font-mono text-[0.625rem]">
                          {w.name.slice(0, 1)}
                        </span>
                        {w.name}
                      </MenuItem>
                    ))}
                  </MenuPopup>
                </DropdownMenu>
              )}
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={() => setPaletteOpen(true)}>
                <Search />
                <span className="flex-1">{t.components.shell.search}</span>
                <Kbd>⌘K</Kbd>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>{t.components.shell.projects}</SidebarGroupLabel>
            {canCreateProject && (
              <SidebarGroupAction
                aria-label={t.components.shell.newProject.open}
                title={t.components.shell.newProject.open}
                onClick={() => setNewProjectOpen(true)}
              >
                <Plus />
              </SidebarGroupAction>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {projects.isPending
                  ? [0, 1, 2].map((i) => (
                      <SidebarMenuItem key={i}>
                        {/* not SidebarMenuSkeleton: its random width
                            differs between server and client render */}
                        <div className="flex h-8 items-center gap-2 px-2">
                          <Skeleton className="size-4 rounded-[4px]" />
                          <Skeleton className="h-3.5 w-28" />
                        </div>
                      </SidebarMenuItem>
                    ))
                  : projects.data?.map((p) => (
                      <SidebarMenuItem key={p.id}>
                        <SidebarMenuButton
                          isActive={currentProject === p.slug}
                          render={
                            <Link
                              href={`/${workspaceSlug}/${p.slug}`}
                              aria-current={
                                currentProject === p.slug ? "page" : undefined
                              }
                            />
                          }
                        >
                          <ProjectGlyph projectKey={p.key} />
                          <span className="truncate">{p.name}</span>
                        </SidebarMenuButton>
                        <SidebarMenuBadge className="num text-muted-foreground text-[0.625rem]">
                          {p.key}
                        </SidebarMenuBadge>
                      </SidebarMenuItem>
                    ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup>
            <SidebarGroupLabel>
              {t.components.shell.workspace}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {settingsLinks.map(({ slug, icon: Icon }) => {
                  const active =
                    segments[1] === "settings" && segments[2] === slug;
                  return (
                    <SidebarMenuItem key={slug}>
                      <SidebarMenuButton
                        isActive={active}
                        render={
                          <Link
                            href={`/${workspaceSlug}/settings/${slug}`}
                            aria-current={active ? "page" : undefined}
                          />
                        }
                      >
                        <Icon />
                        {t.components.shell[slug]}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu workspaceSlug={workspaceSlug} locale={locale} />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail
          aria-label={t.components.shell.toggleSidebar}
          title={t.components.shell.toggleSidebar}
        />
      </Sidebar>

      <SidebarInset className="min-h-0 overflow-hidden md:h-[calc(100svh-1rem)]">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b px-2 md:hidden">
          <SidebarTrigger aria-label={t.components.shell.openMenu} />
          <Logo animate={false} className="[--h:1.25rem]" />
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
      </SidebarInset>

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
      {workspace && canCreateProject && (
        <NewProjectDialog
          workspaceId={workspace.id}
          workspaceSlug={workspaceSlug}
          open={newProjectOpen}
          onOpenChange={setNewProjectOpen}
        />
      )}
    </SidebarProvider>
  );
}

function WorkspaceName({ workspace }: { workspace: Workspace }) {
  return (
    <>
      <span className="bg-foreground text-background grid size-8 shrink-0 place-items-center rounded-lg font-mono text-[0.8125rem] font-medium">
        {workspace.name.slice(0, 1)}
      </span>
      <span className="grid min-w-0 flex-1 leading-tight">
        <span className="text-foreground truncate text-[0.8125rem] font-medium">
          {workspace.name}
        </span>
        <span className="num text-muted-foreground truncate text-[0.6875rem]">
          {workspace.slug}
        </span>
      </span>
    </>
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
