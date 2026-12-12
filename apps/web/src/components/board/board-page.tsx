"use client";

import {
  Feedback,
  KeyboardSensor,
  PointerActivationConstraints,
  PointerSensor,
} from "@dnd-kit/dom";
import { move as moveItems } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { Bot, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PresenceLayer } from "@/components/presence/presence-layer";
import { DitherScene } from "@/components/scene/dither-scene";
import { Tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { useT } from "@/i18n/use-t";
import { useServices } from "@/lib/api/context";
import {
  groupByStatus,
  isPending,
  useCreateTask,
  useDeleteTask,
  useLabels,
  useMe,
  useMembers,
  useMoveTask,
  useProjects,
  useTasks,
  useUpdateTask,
  useWorkspaces,
} from "@/lib/api/hooks";
import { can } from "@/lib/api/permissions";
import { STATUSES, type Status, type Task } from "@/lib/api/types";
import { nextNumber } from "@/lib/board/formation";
import { resolveShortcut } from "@/lib/board/shortcuts";
import { whenIdle } from "@/lib/idle";
import { viaKeyboard } from "@/lib/input-modality";
import { rankAtEnd, rankForMove } from "@/lib/rank";
import { BoardColumn } from "./board-column";
import { BoardSkeleton } from "./board-skeleton";
import { CardMenu } from "./card-menu";
import { TaskCard } from "./task-card";
import { TaskComposer } from "./task-composer";
import { useAgentsToggle } from "./use-agents-toggle";
import { useCollapsedColumns } from "./use-collapsed-columns";
import { useDraftCreate } from "./use-draft-create";
import { useRemoteMotion } from "./use-remote-motion";

// Off the first load: the panel opens on a click, so its code (menus,
// markdown, the landscape) is fetched when the browser is idle; the demo
// agents only when someone turns them on.
const loadPanel = () => import("./task-panel");
const TaskPanel = dynamic(() => loadPanel().then((m) => m.TaskPanel), {
  ssr: false,
});
const AgentLayer = dynamic(() => import("./agents").then((m) => m.AgentLayer), {
  ssr: false,
});
const LiveAgentLayer = dynamic(
  () => import("./live-agents").then((m) => m.LiveAgentLayer),
  { ssr: false },
);

/** Reads and writes ?task= without a server round trip. */
function useTaskParam() {
  const params = useSearchParams();
  const pathname = usePathname();
  const task = params.get("task");
  const wantsNew = params.get("new") !== null;

  const set = useCallback(
    (next: { task?: string | null; new?: boolean }) => {
      const url = new URL(window.location.href);
      if (next.task !== undefined) {
        if (next.task) url.searchParams.set("task", next.task);
        else url.searchParams.delete("task");
      }
      if (next.new === false) url.searchParams.delete("new");
      window.history.replaceState(null, "", `${pathname}${url.search}`);
    },
    [pathname],
  );
  return { task, wantsNew, set };
}

type TaskParam = ReturnType<typeof useTaskParam>;

/** The same shape as `useTaskParam`, kept in state: the open task and the
 *  "new" flag never reach the address bar. For a board embedded in a page. */
function useLocalTaskParam(): TaskParam {
  const [task, setTask] = useState<string | null>(null);
  const set = useCallback((next: { task?: string | null; new?: boolean }) => {
    if (next.task !== undefined) setTask(next.task);
  }, []);
  return { task, wantsNew: false, set };
}

export function BoardPage(props: {
  workspaceSlug: string;
  projectSlug: string;
}) {
  const param = useTaskParam();
  return <BoardView {...props} param={param} />;
}

/**
 * The board inside another page (the landing's hero). Its task panel is local
 * state instead of `?task=`, and its shortcuts listen on the board itself, so
 * keys only act while focus is in it and the page keeps arrows and letters.
 */
export function EmbeddedBoard({
  agents = true,
  ...props
}: {
  workspaceSlug: string;
  projectSlug: string;
  /** false: no simulated agents, whatever the visitor saved */
  agents?: boolean;
}) {
  const param = useLocalTaskParam();
  return <BoardView {...props} param={param} embedded agents={agents} />;
}

function BoardView({
  workspaceSlug,
  projectSlug,
  param,
  embedded = false,
  agents = true,
}: {
  workspaceSlug: string;
  projectSlug: string;
  param: TaskParam;
  embedded?: boolean;
  agents?: boolean;
}) {
  const t = useT();
  const workspaces = useWorkspaces();
  const workspace = workspaces.data?.find((w) => w.slug === workspaceSlug);
  const projects = useProjects(workspace?.id);
  const project = projects.data?.find((p) => p.slug === projectSlug);
  const tasksQuery = useTasks(project?.id);
  const labelsQuery = useLabels(workspace?.id);
  const membersQuery = useMembers(workspace?.id);
  const me = useMe();

  const queries = [
    workspaces,
    projects,
    tasksQuery,
    labelsQuery,
    membersQuery,
    me,
  ];
  const failed = queries.some((q) => q.isError);
  const loading =
    !failed &&
    (workspaces.isPending ||
      (!!workspace && projects.isPending) ||
      (!!project && tasksQuery.isPending) ||
      (!!workspace && (labelsQuery.isPending || membersQuery.isPending)) ||
      me.isPending);

  if (failed) {
    return (
      <div className="grid flex-1 place-items-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t.components.board.error.title}</EmptyTitle>
            <EmptyDescription>
              {t.components.board.error.description}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                for (const q of queries) if (q.isError) q.refetch();
              }}
            >
              {t.components.board.error.retry}
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    );
  }
  if (loading) return <BoardSkeleton />;
  if (!workspace || !project || !tasksQuery.data || !me.data) {
    return (
      <div className="grid flex-1 place-items-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{t.components.board.missing.title}</EmptyTitle>
            <EmptyDescription>
              {t.components.board.missing.description}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const role = membersQuery.data?.find((m) => m.userId === me.data?.id)?.role;

  return (
    <Board
      key={project.id}
      project={project}
      tasks={tasksQuery.data}
      labels={labelsQuery.data ?? []}
      members={membersQuery.data ?? []}
      canEdit={role ? can.editTasks(role) : false}
      param={param}
      embedded={embedded}
      agents={agents}
    />
  );
}

type BoardProps = {
  project: NonNullable<ReturnType<typeof useProjects>["data"]>[number];
  tasks: Task[];
  labels: NonNullable<ReturnType<typeof useLabels>["data"]>;
  members: NonNullable<ReturnType<typeof useMembers>["data"]>;
  canEdit: boolean;
  param: TaskParam;
  embedded: boolean;
  /** false: the simulated agents never run here */
  agents: boolean;
};

function Board({
  project,
  tasks,
  labels,
  members,
  canEdit,
  param,
  embedded,
  agents,
}: BoardProps) {
  const t = useT();
  const create = useCreateTask(project);
  const update = useUpdateTask(project.id);
  const move = useMoveTask(project.id);
  const remove = useDeleteTask(project.id);

  const columns = useMemo(() => groupByStatus(tasks), [tasks]);
  // The column a new task is forming in; its draft outlives the composer, so
  // Esc or a click away keeps the words for the next C
  const [composer, setComposer] = useState<Status | null>(null);
  const { draft, setDraft, submit } = useDraftCreate(
    create.mutateAsync,
    labels,
    members,
  );
  const { collapsed, toggle: toggleColumn } = useCollapsedColumns(project.id);
  // a folded column renders no cards, so it opens to show the new one form
  const compose = useCallback(
    (status: Status) => {
      if (collapsed.has(status)) toggleColumn(status);
      setComposer(status);
    },
    [collapsed, toggleColumn],
  );
  const [focusedId, setFocusedId] = useState<string | null>(null);
  // The column pressed last: C creates there when no card has focus
  const pickedColumn = useRef<Status | null>(null);
  // How the live drag started; the board's data-drag-input lets CSS skip the
  // lift for keyboard drags, and a key pressed mid-drag does not change it
  const [dragInput, setDragInput] = useState<"pointer" | "keyboard" | null>(
    null,
  );
  const dragging = dragInput !== null;
  // While a drag is live the columns render from this id layout, which the
  // drag's own events rearrange; the query cache is only touched on drop.
  const [layout, setLayout] = useState<Record<Status, string[]> | null>(null);
  const layoutRef = useRef<Record<Status, string[]> | null>(null);
  const lastDragEnd = useRef(0);
  const boardRef = useRef<HTMLDivElement>(null);
  useRemoteMotion(boardRef, project.id);
  const [agentsToggled, toggleAgents] = useAgentsToggle();
  // The simulated agents write with the signed-in account; on the real API
  // they would move real tasks, so they exist in the demo only.
  const hasAgents = Boolean(useServices().demo) && agents;
  const agentsOn = hasAgents && agentsToggled;
  useEffect(
    () =>
      whenIdle(() => {
        void loadPanel();
      }),
    [],
  );
  // A card dropped into Done by pointer pops its check once
  const [landedId, setLandedId] = useState<string | null>(null);
  useEffect(() => {
    if (!landedId) return;
    const id = setTimeout(() => setLandedId(null), 400);
    return () => clearTimeout(id);
  }, [landedId]);

  const focusedTask = tasks.find((task) => task.id === focusedId);
  const openLive = tasks.find((task) => task.identifier === param.task);

  // ---- panel presence: slide out on pointer use, vanish on keyboard use ----
  const [shown, setShown] = useState<Task | undefined>(openLive);
  const [exiting, setExiting] = useState(false);
  const instantOpen = useRef(false);
  useEffect(() => {
    if (openLive) {
      setShown((prev) => {
        if (!prev) instantOpen.current = viaKeyboard();
        return openLive;
      });
      setExiting(false);
      return;
    }
    if (!shown) return;
    if (viaKeyboard()) {
      setShown(undefined);
      return;
    }
    setExiting(true);
    const id = setTimeout(() => {
      setShown(undefined);
      setExiting(false);
    }, 150);
    return () => clearTimeout(id);
  }, [openLive, shown]);

  // ?new=1 opens the composer (palette and sidebar link here)
  useEffect(() => {
    if (param.wantsNew) {
      compose("backlog");
      param.set({ new: false });
    }
  }, [param.wantsNew, param.set, compose]);

  const focusCard = useCallback((id: string) => {
    setFocusedId(id);
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(
        `[data-task-id="${CSS.escape(id)}"]`,
      );
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }, []);

  const openTask = useCallback(
    (task: Task) => param.set({ task: task.identifier }),
    [param.set],
  );
  const closePanel = useCallback(() => {
    param.set({ task: null });
    if (focusedId) focusCard(focusedId);
  }, [param.set, focusedId, focusCard]);

  // ---- keyboard ---------------------------------------------------------
  const stateRef = useRef({
    columns,
    focusedTask,
    composer,
    dragging,
    canEdit,
    openLive,
    collapsed,
  });
  stateRef.current = {
    columns,
    focusedTask,
    composer,
    dragging,
    canEdit,
    openLive,
    collapsed,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = stateRef.current;
      if (s.dragging) return;
      const action = resolveShortcut(e);
      if (!action || action.type === "palette" || action.type === "help")
        return;

      const onCard = !!(e.target as Element | null)?.closest?.(
        "[data-task-card]",
      );

      switch (action.type) {
        case "newTask":
          if (!s.canEdit) return;
          e.preventDefault();
          compose(s.focusedTask?.status ?? pickedColumn.current ?? "backlog");
          return;
        case "escape":
          if (s.composer) setComposer(null);
          else if (s.openLive) closePanel();
          return;
        case "move": {
          e.preventDefault();
          // a folded column's cards are not on screen to focus
          const order = STATUSES.map((st) =>
            s.collapsed.has(st) ? [] : s.columns[st],
          );
          let col = order.findIndex((c) =>
            c.some((task) => task.id === s.focusedTask?.id),
          );
          let row =
            col < 0
              ? -1
              : order[col].findIndex((task) => task.id === s.focusedTask?.id);
          if (col < 0) {
            col = order.findIndex((c) => c.length > 0);
            if (col < 0) return;
            row = 0;
          } else if (action.direction === "up") {
            row = Math.max(0, row - 1);
          } else if (action.direction === "down") {
            row = Math.min(order[col].length - 1, row + 1);
          } else {
            const step = action.direction === "left" ? -1 : 1;
            let next = col + step;
            while (
              next >= 0 &&
              next < order.length &&
              order[next].length === 0
            ) {
              next += step;
            }
            if (next < 0 || next >= order.length) return;
            col = next;
            row = Math.min(row, order[col].length - 1);
          }
          focusCard(order[col][row].id);
          return;
        }
        case "open":
          if (onCard && s.focusedTask) {
            e.preventDefault();
            openTask(s.focusedTask);
          }
          return;
        case "setStatus": {
          const task = s.focusedTask;
          if (!task || !s.canEdit || isPending(task)) return;
          if (task.status === action.status) return;
          e.preventDefault();
          const rank = rankForMove(
            s.columns[action.status],
            task.id,
            s.columns[action.status].length,
          );
          move.mutate({ id: task.id, status: action.status, rank });
          focusCard(task.id);
          return;
        }
      }
    };
    // an embedded board hears only the keys pressed inside it
    const scope: HTMLElement | Document | null = embedded
      ? boardRef.current
      : document;
    scope?.addEventListener("keydown", onKey as EventListener);
    return () => scope?.removeEventListener("keydown", onKey as EventListener);
  }, [closePanel, compose, embedded, focusCard, move, openTask]);

  // ---- drag and drop ----------------------------------------------------
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const sensors = useMemo(
    () => [
      PointerSensor.configure({
        activationConstraints: (event) =>
          event.pointerType === "touch"
            ? [
                new PointerActivationConstraints.Delay({
                  value: 200,
                  tolerance: 8,
                }),
              ]
            : [new PointerActivationConstraints.Distance({ value: 4 })],
      }),
      KeyboardSensor.configure({
        // Enter opens a card, so only Space picks one up
        keyboardCodes: {
          start: ["Space"],
          cancel: ["Escape"],
          end: ["Space", "Enter"],
          up: ["ArrowUp"],
          down: ["ArrowDown"],
          left: ["ArrowLeft"],
          right: ["ArrowRight"],
        },
      }),
    ],
    [],
  );

  // biome-ignore lint/suspicious/noExplicitAny: dnd-kit's plugin list type is internal
  const plugins = useMemo<any>(
    // biome-ignore lint/suspicious/noExplicitAny: same
    () => (defaults: any[]) => [
      ...defaults.filter((p) => p !== Feedback),
      Feedback.configure({
        // Settles like a critically damped spring: fast, no overshoot
        dropAnimation: reduced
          ? { duration: 0 }
          : { duration: 220, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
      }),
    ],
    [reduced],
  );

  const taskById = new Map(tasks.map((x) => [x.id, x]));
  const view = (status: Status): Task[] =>
    layout
      ? layout[status].flatMap((id) => {
          const found = taskById.get(id);
          return found ? [found] : [];
        })
      : columns[status];

  // Enter: the card shows at once (optimistic) and the mold stays for the
  // next one. Shift+Enter: description and images live in the panel, so it
  // opens there once the task exists.
  const createFromDraft = (status: Status, open: boolean) => {
    if (!open) return submit(status);
    setComposer(null);
    submit(status, (saved) => {
      setFocusedId(saved.id);
      openTask(saved);
    });
  };

  // a viewer never composes, even if the role changed mid-draft
  const composing = canEdit ? composer : null;
  const empty = tasks.length === 0 && composing === null;
  const labelById = new Map(labels.map((l) => [l.id, l]));
  const userById = new Map(members.map((m) => [m.userId, m.user]));

  return (
    <div
      ref={boardRef}
      className="relative flex min-h-0 flex-1 flex-col outline-none"
      data-testid="board"
      tabIndex={embedded ? -1 : undefined}
      data-drag-input={dragInput ?? undefined}
    >
      <header className="flex h-11 shrink-0 items-center justify-between border-b pr-2 pl-5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-[0.9375rem] font-medium tracking-tight">
            {project.name}
          </h1>
          <span className="num text-muted-foreground text-[0.6875rem]">
            {project.key}
          </span>
          {!canEdit && (
            <span className="tag text-muted-foreground">
              {t.components.board.readOnly}
            </span>
          )}
        </div>
        {canEdit && (
          <div className="flex items-center gap-1.5">
            {hasAgents && (
              <Tip label={t.components.board.agents.hint}>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-pressed={agentsOn}
                  data-agents-toggle
                  onClick={toggleAgents}
                  className="aria-pressed:bg-foreground/8"
                >
                  <Bot />
                  <span className="text-[0.8125rem]">
                    {t.components.board.agents.toggle}
                  </span>
                  {agentsOn && <span className="agents-live" aria-hidden />}
                </Button>
              </Tip>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => compose("backlog")}
            >
              <Plus />
              <span className="text-[0.8125rem]">
                {t.components.board.column.add}
              </span>
              <Kbd>C</Kbd>
            </Button>
          </div>
        )}
      </header>

      {/* The landing's living field, turned down: it shows through the lanes
          and the empty space under them, never behind a card */}
      <DitherScene
        className="board-field"
        scenes={["topo", "mesh", "signal"]}
        cell={4}
        fps={10}
        mask="none"
        interactive={false}
      />

      {empty ? (
        <div className="grid flex-1 place-items-center p-6">
          <Empty>
            <EmptyHeader>
              <EmptyTitle>{t.components.board.empty.title}</EmptyTitle>
              <EmptyDescription>
                {t.components.board.empty.description}
              </EmptyDescription>
            </EmptyHeader>
            {canEdit && (
              <EmptyContent>
                <Button onClick={() => compose("backlog")}>
                  {t.components.board.column.add}
                  <Kbd className="bg-primary-foreground/15 text-primary-foreground">
                    C
                  </Kbd>
                </Button>
              </EmptyContent>
            )}
          </Empty>
        </div>
      ) : (
        <DragDropProvider
          sensors={sensors}
          plugins={plugins}
          onDragStart={() => {
            setDragInput(viaKeyboard() ? "keyboard" : "pointer");
            const initial = Object.fromEntries(
              STATUSES.map((st) => [st, columns[st].map((x) => x.id)]),
            ) as Record<Status, string[]>;
            layoutRef.current = initial;
            setLayout(initial);
          }}
          onDragOver={(event) => {
            if (!layoutRef.current) return;
            const next = moveItems(layoutRef.current, event);
            layoutRef.current = next;
            setLayout(next);
          }}
          onDragEnd={(event) => {
            const final = layoutRef.current;
            layoutRef.current = null;
            const byPointer = dragInput === "pointer";
            setDragInput(null);
            lastDragEnd.current = Date.now();
            const { source } = event.operation;
            const id = source?.id;
            if (!event.canceled && final && id != null) {
              const status = STATUSES.find((st) =>
                final[st].includes(id as string),
              );
              const task = tasks.find((x) => x.id === id);
              if (status && task) {
                const index = final[status].indexOf(task.id);
                const before = columns[task.status].findIndex(
                  (x) => x.id === task.id,
                );
                if (status !== task.status || index !== before) {
                  // rank against the neighbours the user saw when dropping
                  const shownColumn = final[status].flatMap((tid) => {
                    const t = tasks.find((x) => x.id === tid);
                    return t ? [t] : [];
                  });
                  const rank = rankForMove(shownColumn, task.id, index);
                  move.mutate({ id: task.id, status, rank });
                  setFocusedId(task.id);
                  if (
                    status === "done" &&
                    task.status !== "done" &&
                    byPointer
                  ) {
                    setLandedId(task.id);
                  }
                }
              }
            }
            // The cache already shows the drop (the move applied synchronously)
            setLayout(null);
          }}
        >
          <div
            className="board-scroll relative grid min-h-0 flex-1 gap-2 overflow-x-auto p-2"
            style={{
              gridTemplateColumns: STATUSES.map((st) =>
                collapsed.has(st) ? "2.5rem" : "minmax(13.5rem,1fr)",
              ).join(" "),
            }}
          >
            {STATUSES.map((status) => (
              <BoardColumn
                key={status}
                status={status}
                count={view(status).length}
                canEdit={canEdit}
                collapsed={collapsed.has(status)}
                onToggle={() => toggleColumn(status)}
                onCompose={() => compose(status)}
                onPick={() => {
                  // a card focused earlier no longer says where the person is
                  setFocusedId(null);
                  pickedColumn.current = status;
                }}
                composer={
                  composing === status && (
                    <TaskComposer
                      identifier={`${project.key}-${nextNumber(tasks)}`}
                      labels={labels}
                      members={members}
                      draft={draft}
                      onDraft={setDraft}
                      onCreate={(open) => createFromDraft(status, open)}
                      onClose={() => setComposer(null)}
                    />
                  )
                }
              >
                {view(status).map((task, index) => (
                  <CardMenu
                    key={task.id}
                    task={task}
                    labels={labels}
                    members={members}
                    canEdit={canEdit && !isPending(task)}
                    onOpen={() => {
                      setFocusedId(task.id);
                      openTask(task);
                    }}
                    onUpdate={(patch) => update.mutate({ id: task.id, patch })}
                    onDelete={() => remove.mutate(task)}
                  >
                    <TaskCard
                      task={task}
                      index={index}
                      group={status}
                      labels={task.labelIds.flatMap((id) => {
                        const label = labelById.get(id);
                        return label ? [label] : [];
                      })}
                      assignee={
                        task.assigneeId
                          ? userById.get(task.assigneeId)
                          : undefined
                      }
                      selected={openLive?.id === task.id}
                      landed={landedId === task.id}
                      draggable={canEdit}
                      onOpen={(clicked) => {
                        // a drop should not also count as a click
                        if (Date.now() - lastDragEnd.current < 200) return;
                        setFocusedId(clicked.id);
                        openTask(clicked);
                      }}
                      onFocus={(focused) => setFocusedId(focused.id)}
                    />
                  </CardMenu>
                ))}
              </BoardColumn>
            ))}
          </div>
        </DragDropProvider>
      )}

      {/* people on this board, through the API's socket or a LAN link (ADR 0023) */}
      <PresenceLayer root={boardRef} projectId={project.id} />

      {/* real agents, writing through the API with an access token (ADR 0022) */}
      {!hasAgents && (
        <LiveAgentLayer root={boardRef} projectId={project.id} tasks={tasks} />
      )}

      {agentsOn && canEdit && !empty && (
        <AgentLayer
          root={boardRef}
          tasks={tasks}
          labels={labels}
          busy={new Set(openLive ? [openLive.id] : [])}
          paused={dragging}
          onMove={(task, to) =>
            move.mutate({
              id: task.id,
              status: to,
              rank: rankAtEnd(columns[to]),
            })
          }
          onUpdate={(task, patch) => update.mutate({ id: task.id, patch })}
        />
      )}

      {shown && (
        <TaskPanel
          task={openLive ?? shown}
          labels={labels}
          members={members}
          canEdit={canEdit && !isPending(shown)}
          instant={instantOpen.current}
          exiting={exiting}
          onUpdate={(patch) => update.mutate({ id: shown.id, patch })}
          onDelete={() => {
            remove.mutate(shown);
            closePanel();
          }}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
