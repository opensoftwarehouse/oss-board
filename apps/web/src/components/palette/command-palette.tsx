"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Fragment, startTransition, useMemo } from "react";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandDialogPrimitive,
  CommandEmpty,
  CommandFooter,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
  CommandSeparator,
} from "@/components/ui/command";
import { toastManager } from "@/components/ui/toast";
import type { Locale } from "@/i18n/generated";
import { type Dict, useT } from "@/i18n/use-t";
import { useServices } from "@/lib/api/context";
import { parseIdentifier } from "@/lib/api/ids";
import type { Project, Task } from "@/lib/api/types";
import { changeLocale } from "@/lib/locale";

type Item = { value: string; label: string; run: () => void };
type Group = { value: string; items: Item[] };

export function CommandPalette({
  open,
  onOpenChange,
  workspaceSlug,
  projects,
  locale,
  onNewTask,
  onShowHelp,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceSlug: string;
  projects: Project[];
  locale: Locale;
  onNewTask: () => void;
  onShowHelp: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const { demo } = useServices();
  const { resolvedTheme, setTheme } = useTheme();

  const groups = useMemo<Group[]>(() => {
    if (!open) return [];
    const go = (path: string) => () => router.push(path);

    const tasks = qc
      .getQueriesData<Task[]>({ queryKey: ["tasks"] })
      .flatMap(([, list]) => list ?? []);
    const slugOf = (projectId: string) =>
      projects.find((p) => p.id === projectId)?.slug;

    const dark = resolvedTheme === "dark";
    const actions: Item[] = [
      {
        value: "new",
        label: t.components.palette.actions.newTask,
        run: onNewTask,
      },
      {
        value: "help",
        label: t.components.palette.actions.shortcuts,
        run: onShowHelp,
      },
      {
        value: "members",
        label: t.components.palette.actions.members,
        run: go(`/${workspaceSlug}/settings/members`),
      },
      {
        value: "theme",
        label: dark
          ? t.components.palette.actions.toLight
          : t.components.palette.actions.toDark,
        run: () => setTheme(dark ? "light" : "dark"),
      },
      {
        value: "locale",
        label:
          locale === "en"
            ? t.components.palette.actions.toPt
            : t.components.palette.actions.toEn,
        run: () =>
          startTransition(async () => {
            await changeLocale(locale === "en" ? "pt" : "en");
          }),
      },
    ];
    if (demo) {
      actions.push({
        value: "reset",
        label: t.components.palette.actions.reset,
        run: async () => {
          await demo.resetDemo();
          await qc.invalidateQueries();
          toastManager.add({ title: t.lib.toast.demoReset });
        },
      });
    }

    return [
      {
        value: t.components.palette.groups.projects,
        items: projects.map((p) => ({
          value: `project:${p.id}`,
          label: `${p.key} ${p.name}`,
          run: go(`/${workspaceSlug}/${p.slug}`),
        })),
      },
      { value: t.components.palette.groups.actions, items: actions },
      {
        value: t.components.palette.groups.tasks,
        items: tasks
          .filter((task) => slugOf(task.projectId))
          .map((task) => ({
            value: `task:${task.id}`,
            label: `${task.identifier} ${task.title}`,
            run: go(
              `/${workspaceSlug}/${slugOf(task.projectId)}?task=${task.identifier}`,
            ),
          })),
      },
    ].filter((g) => g.items.length > 0);
  }, [
    open,
    t,
    projects,
    qc,
    router,
    workspaceSlug,
    resolvedTheme,
    setTheme,
    locale,
    onNewTask,
    onShowHelp,
    demo,
  ]);

  // Typing a bare identifier ("OSS-12") that is not loaded yet still works:
  // jump to the project whose key matches and let the board open it.
  const byIdentifier = (query: string) => {
    const id = parseIdentifier(query);
    const project = id && projects.find((p) => p.key === id.key);
    if (project && id) {
      onOpenChange(false);
      router.push(
        `/${workspaceSlug}/${project.slug}?task=${id.key}-${id.number}`,
      );
    }
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandDialogPopup>
        <Command items={groups}>
          <CommandInput
            placeholder={t.components.palette.placeholder}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.defaultPrevented) {
                byIdentifier((e.target as HTMLInputElement).value);
              }
            }}
          />
          <CommandPanel>
            <CommandEmpty>{t.components.palette.empty}</CommandEmpty>
            <CommandList>
              {(group: Group, index: number) => (
                <Fragment key={group.value}>
                  <CommandGroup items={group.items}>
                    <CommandGroupLabel>{group.value}</CommandGroupLabel>
                    <CommandCollection>
                      {(item: Item) => (
                        <CommandItem
                          key={item.value}
                          value={item.label}
                          onClick={() => {
                            onOpenChange(false);
                            item.run();
                          }}
                        >
                          {item.label}
                        </CommandItem>
                      )}
                    </CommandCollection>
                  </CommandGroup>
                  {index < groups.length - 1 && <CommandSeparator />}
                </Fragment>
              )}
            </CommandList>
          </CommandPanel>
          <CommandFooter>
            <span className="label text-[0.625rem]">
              ↵ {t.components.palette.footer.select}
            </span>
            <span className="label text-[0.625rem]">
              esc {t.components.palette.footer.close}
            </span>
          </CommandFooter>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  );
}

const shortcuts = (t: Dict) =>
  [
    ["C", t.components.palette.shortcuts.newTask],
    ["⌘K", t.components.palette.shortcuts.palette],
    ["Esc", t.components.palette.shortcuts.close],
    ["↑ ↓ ← →", t.components.palette.shortcuts.move],
    ["J K", t.components.palette.shortcuts.moveVi],
    ["↵", t.components.palette.shortcuts.open],
    ["1 – 5", t.components.palette.shortcuts.status],
    ["Space", t.components.palette.shortcuts.lift],
    ["?", t.components.palette.shortcuts.help],
  ] as const;

export function ShortcutsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandDialogPopup>
        <CommandDialogPrimitive.Title className="label text-muted-foreground border-b px-5 py-3.5">
          {t.components.palette.shortcuts.title}
        </CommandDialogPrimitive.Title>
        <dl className="bg-border grid grid-cols-[auto_1fr] gap-px gap-x-6 overflow-y-auto p-0">
          {shortcuts(t).map(([keys, label]) => (
            <Fragment key={keys}>
              <dt className="label bg-popover text-foreground px-5 py-3">
                {keys}
              </dt>
              <dd className="bg-popover text-muted-foreground py-3 pr-5 text-[0.8125rem]">
                {label}
              </dd>
            </Fragment>
          ))}
        </dl>
      </CommandDialogPopup>
    </CommandDialog>
  );
}
