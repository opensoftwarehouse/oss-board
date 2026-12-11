"use client";

import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { toastManager } from "@/components/ui/toast";
import { useT } from "@/i18n/use-t";
import { nextNumber } from "@/lib/board/formation";
import { byRank, rankAtEnd } from "@/lib/rank";
import {
  keys,
  mergeFetched,
  patchTask,
  refreshLabelUse,
  removeTask,
  upsertFresh,
  upsertLabel,
  upsertTask,
} from "./cache";
import { useServices } from "./context";
import type {
  AccessToken,
  CreateAccessTokenInput,
  CreateInviteInput,
  CreateLabelInput,
  CreateProjectInput,
  CreateTaskInput,
  CreateWorkspaceInput,
  CursorSkin,
  Label,
  Project,
  Role,
  Status,
  Task,
  TaskChanges,
  TaskDetail,
  UpdateLabelInput,
  UpdateTaskInput,
  User,
  Workspace,
} from "./types";

// ---- reads ---------------------------------------------------------------

export function useMe() {
  const { api } = useServices();
  return useQuery({ queryKey: keys.me, queryFn: () => api.getMe() });
}

export function useWorkspaces() {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.workspaces,
    queryFn: () => api.listWorkspaces(),
  });
}

export function useProjects(workspaceId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.projects(workspaceId ?? ""),
    queryFn: () => api.listProjects(workspaceId as string),
    enabled: !!workspaceId,
  });
}

export function useLabels(workspaceId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.labels(workspaceId ?? ""),
    queryFn: () => api.listLabels(workspaceId as string),
    enabled: !!workspaceId,
  });
}

/** Live tasks per label id, for the labels page; refetched when it opens. */
export function useLabelUsage(workspaceId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.labelUsage(workspaceId ?? ""),
    queryFn: () => api.listLabelUsage(workspaceId as string),
    enabled: !!workspaceId,
    staleTime: 0,
  });
}

export function useLabelTasks(labelId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.labelTasks(labelId ?? ""),
    queryFn: () => api.listLabelTasks(labelId as string),
    enabled: !!labelId,
    staleTime: 0,
  });
}

/** An image's bytes, fetched with the session's token (ADR 0024). */
export function useAttachment(attachmentId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.attachment(attachmentId ?? ""),
    queryFn: () => api.getAttachment(attachmentId as string),
    enabled: !!attachmentId,
    // an id never changes its bytes
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useTasks(projectId: string | undefined) {
  const { api } = useServices();
  const qc = useQueryClient();
  return useQuery({
    queryKey: keys.tasks(projectId ?? ""),
    // merged as the fetch lands, so it cannot undo events that arrived while
    // it was in flight; not in structuralSharing, which also runs on every
    // setQueryData and would filter optimistic writes
    queryFn: async () => {
      const fetched = await api.listTasks(projectId as string);
      const key = keys.tasks(projectId as string);
      return mergeFetched(qc, qc.getQueryData<Task[]>(key), fetched);
    },
    enabled: !!projectId,
  });
}

/** One task with its description, for the panel; lists leave it out. */
export function useTask(taskId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.task(taskId ?? ""),
    queryFn: () => api.getTask(taskId as string),
    enabled: !!taskId,
    // Events patch it only while this client is connected; opening the panel
    // again refetches so a change missed meanwhile shows before anyone edits
    staleTime: 0,
  });
}

export function useMembers(workspaceId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.members(workspaceId ?? ""),
    queryFn: () => api.listMembers(workspaceId as string),
    enabled: !!workspaceId,
  });
}

/** Only for people who manage members: the list holds the live links. */
export function useInvites(
  workspaceId: string | undefined,
  canManage: boolean,
) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.invites(workspaceId ?? ""),
    queryFn: () => api.listInvites(workspaceId as string),
    enabled: !!workspaceId && canManage,
  });
}

export function useAccessTokens() {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.tokens,
    queryFn: () => api.listAccessTokens(),
  });
}

// ---- task mutations (all optimistic) -----------------------------------------

export const isPending = (task: Pick<Task, "id">) => task.id.startsWith("tmp_");

function findTask(qc: QueryClient, projectId: string, taskId: string) {
  return qc
    .getQueryData<Task[]>(keys.tasks(projectId))
    ?.find((t) => t.id === taskId);
}

function fail(message: string) {
  toastManager.add({ type: "error", title: message });
}

type Fields = TaskChanges & { description?: string };

/**
 * Undoes a failed optimistic edit, one field at a time. A field that no longer
 * holds what the edit set was changed since by someone else (a realtime
 * event), so it keeps their value. Restoring the whole snapshot would erase
 * that newer change, and its event is not delivered twice.
 */
function undo(
  qc: QueryClient,
  projectId: string,
  taskId: string,
  applied: Fields,
  before: Partial<TaskDetail> | undefined,
) {
  if (!before) return;
  const now: Partial<TaskDetail> = {
    ...findTask(qc, projectId, taskId),
    ...qc.getQueryData<TaskDetail>(keys.task(taskId)),
  };
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const reverted: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(applied)) {
    const key = field as keyof Fields;
    if (same(now[key], value)) reverted[key] = before[key];
  }
  patchTask(qc, projectId, taskId, reverted as Fields);
}

/** Edits of each task still waiting for the server, per cache. */
const inFlight = new WeakMap<QueryClient, Map<string, number>>();

function countEdit(qc: QueryClient, taskId: string, delta: 1 | -1) {
  let edits = inFlight.get(qc);
  if (!edits) {
    edits = new Map();
    inFlight.set(qc, edits);
  }
  const n = (edits.get(taskId) ?? 0) + delta;
  if (n > 0) edits.set(taskId, n);
  else edits.delete(taskId);
}

/**
 * Takes the server's version of a task this client just wrote. While another
 * edit of the task is in flight the fields stay as the optimistic updates
 * left them (applying this older answer would undo the newer edit). With none,
 * the fields this write set come from the server too: an event from someone
 * else, older than this write, may have replaced them while it was in flight,
 * and no event of this client's own write arrives to put them back.
 */
function acknowledge(
  qc: QueryClient,
  projectId: string,
  saved: Task,
  applied: Fields,
) {
  const alone = (inFlight.get(qc)?.get(saved.id) ?? 0) <= 1;
  const fields: Record<string, unknown> = {};
  if (alone) {
    for (const key of Object.keys(applied)) {
      if (key in saved) fields[key] = saved[key as keyof Task];
    }
  }
  patchTask(qc, projectId, saved.id, fields as Fields, saved.version);
}

/**
 * Cancels a running list fetch so it cannot overwrite an optimistic change,
 * and says whether one was running. Nothing restarts a cancelled refetch (a
 * resync's, say), so `resume` runs it again once the change has settled.
 */
function hold(qc: QueryClient, projectId: string) {
  const key = keys.tasks(projectId);
  const running = qc.getQueryState(key)?.fetchStatus === "fetching";
  return {
    cancelled: qc.cancelQueries({ queryKey: key }),
    resume: () => {
      if (running) void qc.invalidateQueries({ queryKey: key });
    },
  };
}

/**
 * Undoes a failed optimistic change to one item of a cached list, leaving the
 * others as realtime events may have changed them meanwhile. A removed item
 * comes back at its old place unless an event already brought it back; a
 * changed one gets back only the fields that still hold what `applied` set.
 */
function revertItem<T extends { id: string }>(
  list: T[] | undefined,
  previous: T[] | undefined,
  id: string,
  applied?: Partial<T>,
): T[] | undefined {
  const index = previous?.findIndex((i) => i.id === id) ?? -1;
  const before = previous?.[index];
  if (!list || !before) return list;
  const current = list.find((i) => i.id === id);
  if (!current) return [...list.slice(0, index), before, ...list.slice(index)];
  if (!applied) return list;
  const reverted = { ...current };
  for (const key of Object.keys(applied) as (keyof T)[]) {
    if (current[key] === applied[key]) reverted[key] = before[key];
  }
  return list.map((i) => (i.id === id ? reverted : i));
}

let tempCounter = 0;

export function useCreateTask(project: Project | undefined) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  const projectId = project?.id ?? "";

  return useMutation({
    mutationFn: (input: CreateTaskInput) => api.createTask(projectId, input),
    onMutate: async (input) => {
      const fetch = hold(qc, projectId);
      await fetch.cancelled;
      const list = qc.getQueryData<Task[]>(keys.tasks(projectId)) ?? [];
      const status = input.status ?? "backlog";
      const number = nextNumber(list);
      const stamp = new Date().toISOString();
      const temp: Task = {
        id: `tmp_${++tempCounter}`,
        projectId,
        number,
        identifier: `${project?.key ?? ""}-${number}`,
        title: input.title.trim(),
        status,
        priority: input.priority ?? "none",
        labelIds: input.labelIds ?? [],
        assigneeId: input.assigneeId ?? null,
        rank:
          input.rank ??
          rankAtEnd(list.filter((task) => task.status === status)),
        // Below any server version, so the real task always replaces it
        version: 0,
        createdAt: stamp,
        updatedAt: stamp,
      };
      qc.setQueryData<Task[]>(keys.tasks(projectId), (l) =>
        upsertTask(l, temp),
      );
      return { temp, resume: fetch.resume };
    },
    onSettled: (_task, _error, _input, ctx) => ctx?.resume(),
    onSuccess: (task, _input, ctx) => {
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertFresh(removeTask(list, ctx.temp.id), task),
      );
    },
    onError: (_error, _input, ctx) => {
      if (ctx) {
        qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
          removeTask(list, ctx.temp.id),
        );
      }
      fail(t.lib.toast.createFailed);
    },
  });
}

// Update and move keep the optimistic fields on success: applying a slower
// response could undo a newer edit made in the meantime. Only the version is
// taken from the server (see `acknowledge`).
export function useUpdateTask(projectId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateTaskInput }) =>
      api.updateTask(id, patch),
    onMutate: async ({ id, patch }) => {
      countEdit(qc, id, 1);
      const previousDetail = qc.getQueryData<TaskDetail>(keys.task(id));
      const fetch = hold(qc, projectId);
      await Promise.all([
        fetch.cancelled,
        // Cancelling a first load would leave it pending with nothing to
        // restart it, and the panel waiting for a description forever
        previousDetail && qc.cancelQueries({ queryKey: keys.task(id) }),
      ]);
      const before = { ...findTask(qc, projectId, id), ...previousDetail };
      const applied: Fields = {
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      patchTask(qc, projectId, id, applied);
      return { before, applied, resume: fetch.resume };
    },
    onSuccess: (saved, _vars, ctx) =>
      acknowledge(qc, projectId, saved, ctx.applied),
    onError: (_error, { id }, ctx) => {
      if (ctx) undo(qc, projectId, id, ctx.applied, ctx.before);
      fail(t.lib.toast.updateFailed);
    },
    onSettled: (_saved, _error, { id }, ctx) => {
      countEdit(qc, id, -1);
      ctx?.resume();
    },
  });
}

type MoveVars = { id: string; status: Status; rank: string };
type MoveRun = MoveVars & { previous?: Task; resume: () => void };

/**
 * Moving applies to the cache synchronously, inside the call, not in an async
 * onMutate: a drag hands its layout back to React the moment it ends, and the
 * card must already be where it was dropped.
 */
export function useMoveTask(projectId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  const mutation = useMutation({
    mutationFn: ({ id, status, rank }: MoveRun) =>
      api.moveTask(id, status, rank),
    onSuccess: (saved, { status, rank }) =>
      acknowledge(qc, projectId, saved, { status, rank }),
    onError: (_error, { id, status, rank, previous }) => {
      undo(qc, projectId, id, { status, rank }, previous);
      fail(t.lib.toast.moveFailed);
    },
    onSettled: (_saved, _error, { id, resume }) => {
      countEdit(qc, id, -1);
      resume();
    },
  });
  const { mutate: run } = mutation;

  const mutate = useCallback(
    (vars: MoveVars) => {
      const previous = findTask(qc, projectId, vars.id);
      countEdit(qc, vars.id, 1);
      const fetch = hold(qc, projectId);
      // Card and detail both, so the detail never holds a stale status
      patchTask(qc, projectId, vars.id, {
        status: vars.status,
        rank: vars.rank,
      });
      run({ ...vars, previous, resume: fetch.resume });
    },
    [qc, projectId, run],
  );

  return { mutate };
}

export function useRestoreTask(projectId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  return useMutation({
    mutationFn: (task: Task) => api.restoreTask(task.id),
    onMutate: async (task) => {
      const fetch = hold(qc, projectId);
      await fetch.cancelled;
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertTask(list, task),
      );
      return { resume: fetch.resume };
    },
    onSettled: (_saved, _error, _task, ctx) => ctx?.resume(),
    // The restore is a new write: take the server's copy and its version,
    // unless an event already brought a later one
    onSuccess: (saved) => {
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertFresh(list, saved),
      );
    },
    onError: (_error, task) => {
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        removeTask(list, task.id),
      );
      fail(t.lib.toast.updateFailed);
    },
  });
}

/** Deleting asks for no confirmation: it shows an Undo toast instead. */
export function useDeleteTask(projectId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  const restore = useRestoreTask(projectId);

  return useMutation({
    mutationFn: (task: Task) => api.deleteTask(task.id),
    onMutate: async (task) => {
      const fetch = hold(qc, projectId);
      await fetch.cancelled;
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        removeTask(list, task.id),
      );
      return { resume: fetch.resume };
    },
    onSettled: (_void, _error, _task, ctx) => ctx?.resume(),
    onSuccess: (_void, task) => {
      toastManager.add({
        title: t.lib.toast.taskDeleted,
        description: `${task.identifier} ${task.title}`,
        timeout: 8000,
        actionProps: {
          children: t.lib.toast.undo,
          onClick: () => restore.mutate(task),
        },
      });
    },
    onError: (_error, task) => {
      // an event may have brought a newer copy back meanwhile; keep it
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertFresh(list, task),
      );
      fail(t.lib.toast.deleteFailed);
    },
  });
}

// ---- members and invites ----------------------------------------------------

export function useCreateLabel(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  return useMutation({
    mutationFn: (input: CreateLabelInput) =>
      api.createLabel(workspaceId, input),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: keys.labels(workspaceId) });
      const temp: Label = { id: `tmp_${++tempCounter}`, workspaceId, ...input };
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        upsertLabel(list, temp),
      );
      return { tempId: temp.id };
    },
    onSuccess: (label, _vars, ctx) => {
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        upsertLabel(
          list?.filter((l) => l.id !== ctx?.tempId),
          label,
        ),
      );
    },
    // drop only the temporary label, so realtime labels that arrived
    // meanwhile survive the rollback
    onError: (_error, _vars, ctx) => {
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        list?.filter((l) => l.id !== ctx?.tempId),
      );
      fail(t.lib.toast.labelFailed);
    },
  });
}

export function useUpdateLabel(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateLabelInput }) =>
      api.updateLabel(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: keys.labels(workspaceId) });
      const previous = qc.getQueryData<Label[]>(keys.labels(workspaceId));
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        list?.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      );
      return { previous };
    },
    onError: (_error, { id, patch }, ctx) => {
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        revertItem<Label>(list, ctx?.previous, id, patch as Partial<Label>),
      );
      fail(t.lib.toast.labelFailed);
    },
  });
}

/** Cards and usage counts that show a label, after it left or came back. */
export function useRestoreLabel(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();

  return useMutation({
    mutationFn: (label: Label) => api.restoreLabel(label.id),
    // boards fetched while it was gone came without it; counts moved too
    onSuccess: () => refreshLabelUse(qc, workspaceId),
    onMutate: async (label) => {
      await qc.cancelQueries({ queryKey: keys.labels(workspaceId) });
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        upsertLabel(list, label),
      );
    },
    onError: (_error, label) => {
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        list?.filter((l) => l.id !== label.id),
      );
      fail(t.lib.toast.labelFailed);
    },
  });
}

/** Like tasks: no confirmation, an Undo toast instead. */
export function useDeleteLabel(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  const restore = useRestoreLabel(workspaceId);

  return useMutation({
    mutationFn: (label: Label) => api.deleteLabel(label.id),
    onSettled: () => refreshLabelUse(qc, workspaceId),
    onMutate: async (label) => {
      await qc.cancelQueries({ queryKey: keys.labels(workspaceId) });
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        list?.filter((l) => l.id !== label.id),
      );
    },
    onSuccess: (_void, label) => {
      toastManager.add({
        title: t.lib.toast.labelDeleted,
        description: label.name,
        timeout: 8000,
        actionProps: {
          children: t.lib.toast.undo,
          onClick: () => restore.mutate(label),
        },
      });
    },
    onError: (_error, label) => {
      qc.setQueryData<Label[]>(keys.labels(workspaceId), (list) =>
        upsertLabel(list, label),
      );
      fail(t.lib.toast.labelDeleteFailed);
    },
  });
}

/** Uploads one image; the task's detail refetches to list it. Callers report failures. */
export function useUploadAttachment() {
  const qc = useQueryClient();
  const { api } = useServices();
  return useMutation({
    mutationFn: ({ taskId, file }: { taskId: string; file: File }) =>
      api.uploadAttachment(taskId, file),
    onSuccess: (_saved, { taskId }) =>
      qc.invalidateQueries({ queryKey: keys.task(taskId) }),
  });
}

export function useDeleteAttachment(taskId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  return useMutation({
    mutationFn: (attachmentId: string) => api.deleteAttachment(attachmentId),
    onMutate: async (attachmentId) => {
      await qc.cancelQueries({ queryKey: keys.task(taskId) });
      const before = qc.getQueryData<TaskDetail>(keys.task(taskId));
      if (before)
        qc.setQueryData<TaskDetail>(keys.task(taskId), {
          ...before,
          attachments: before.attachments.filter((a) => a.id !== attachmentId),
        });
      return { before };
    },
    onError: (_error, attachmentId, ctx) => {
      qc.setQueryData<TaskDetail>(keys.task(taskId), (detail) =>
        detail
          ? {
              ...detail,
              attachments:
                revertItem(
                  detail.attachments,
                  ctx?.before?.attachments,
                  attachmentId,
                ) ?? detail.attachments,
            }
          : detail,
      );
      fail(t.lib.toast.attachmentDeleteFailed);
    },
  });
}

export function useUpdateMemberRole(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  type Members = Awaited<ReturnType<typeof api.listMembers>>;

  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: Role }) =>
      api.updateMemberRole(id, role),
    onMutate: async ({ id, role }) => {
      await qc.cancelQueries({ queryKey: keys.members(workspaceId) });
      const previous = qc.getQueryData<Members>(keys.members(workspaceId));
      qc.setQueryData<Members>(keys.members(workspaceId), (list) =>
        list?.map((m) => (m.id === id ? { ...m, role } : m)),
      );
      return { previous };
    },
    onError: (_error, { id, role }, ctx) => {
      qc.setQueryData<Members>(keys.members(workspaceId), (list) =>
        revertItem(list, ctx?.previous, id, { role }),
      );
      fail(t.lib.toast.roleFailed);
    },
  });
}

export function useRemoveMember(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  type Members = Awaited<ReturnType<typeof api.listMembers>>;

  return useMutation({
    mutationFn: (id: string) => api.removeMember(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.members(workspaceId) });
      const previous = qc.getQueryData<Members>(keys.members(workspaceId));
      qc.setQueryData<Members>(keys.members(workspaceId), (list) =>
        list?.filter((m) => m.id !== id),
      );
      return { previous };
    },
    onError: (_error, id, ctx) => {
      qc.setQueryData<Members>(keys.members(workspaceId), (list) =>
        revertItem(list, ctx?.previous, id),
      );
      fail(t.lib.toast.removeFailed);
    },
  });
}

export function useCreateInvite(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  type Invites = Awaited<ReturnType<typeof api.listInvites>>;

  return useMutation({
    mutationFn: (input: CreateInviteInput) =>
      api.createInvite(workspaceId, input),
    onSuccess: (invite) =>
      qc.setQueryData<Invites>(keys.invites(workspaceId), (list) =>
        list?.some((i) => i.id === invite.id)
          ? list
          : [...(list ?? []), invite],
      ),
    onError: () => fail(t.lib.toast.inviteFailed),
  });
}

export function useRevokeInvite(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  type Invites = Awaited<ReturnType<typeof api.listInvites>>;

  return useMutation({
    mutationFn: (id: string) => api.revokeInvite(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.invites(workspaceId) });
      const previous = qc.getQueryData<Invites>(keys.invites(workspaceId));
      qc.setQueryData<Invites>(keys.invites(workspaceId), (list) =>
        list?.filter((i) => i.id !== id),
      );
      return { previous };
    },
    onError: (_error, id, ctx) => {
      qc.setQueryData<Invites>(keys.invites(workspaceId), (list) =>
        revertItem(list, ctx?.previous, id),
      );
      fail(t.lib.toast.revokeFailed);
    },
  });
}

// ---- workspaces, projects, invites, tokens ----------------------------------
// Not optimistic: each answer carries what the next screen needs (a slug, a
// secret), and their forms show the server's refusal (taken, forbidden)
// inline, so callers handle errors rather than a toast.

/** Adds `workspace` to the cached list unless it is there already. */
function addWorkspace(qc: QueryClient, workspace: Workspace) {
  qc.setQueryData<Workspace[]>(keys.workspaces, (list) =>
    list?.some((w) => w.id === workspace.id)
      ? list
      : [...(list ?? []), workspace],
  );
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  const { api } = useServices();
  return useMutation({
    mutationFn: (input: CreateWorkspaceInput) => api.createWorkspace(input),
    onSuccess: (workspace) => addWorkspace(qc, workspace),
  });
}

export function useCreateProject(workspaceId: string) {
  const qc = useQueryClient();
  const { api } = useServices();
  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      api.createProject(workspaceId, input),
    onSuccess: (project) =>
      qc.setQueryData<Project[]>(keys.projects(workspaceId), (list) =>
        list?.some((p) => p.id === project.id)
          ? list
          : [...(list ?? []), project],
      ),
  });
}

export function useAcceptInvite() {
  const qc = useQueryClient();
  const { api } = useServices();
  return useMutation({
    mutationFn: (token: string) => api.acceptInvite(token),
    onSuccess: (workspace) => addWorkspace(qc, workspace),
  });
}

export function useCreateAccessToken() {
  const qc = useQueryClient();
  const { api } = useServices();
  return useMutation({
    mutationFn: (input: CreateAccessTokenInput) => api.createAccessToken(input),
    onSuccess: ({ token }) =>
      qc.setQueryData<AccessToken[]>(keys.tokens, (list) =>
        list?.some((t) => t.id === token.id) ? list : [...(list ?? []), token],
      ),
  });
}

export function useRevokeAccessToken() {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  return useMutation({
    mutationFn: (id: string) => api.revokeAccessToken(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.tokens });
      const previous = qc.getQueryData<AccessToken[]>(keys.tokens);
      qc.setQueryData<AccessToken[]>(keys.tokens, (list) =>
        list?.filter((t) => t.id !== id),
      );
      return { previous };
    },
    onError: (_error, id, ctx) => {
      qc.setQueryData<AccessToken[]>(keys.tokens, (list) =>
        revertItem(list, ctx?.previous, id),
      );
      fail(t.lib.toast.tokenRevokeFailed);
    },
  });
}

/** Saves the cursor skin; the account page's preview follows at once. */
export function useUpdateCursor() {
  const qc = useQueryClient();
  const { api } = useServices();
  const t = useT();
  return useMutation({
    mutationFn: (skin: CursorSkin) => api.updateCursor(skin),
    onMutate: async (skin) => {
      await qc.cancelQueries({ queryKey: keys.me });
      const previous = qc.getQueryData<User>(keys.me);
      if (previous) {
        qc.setQueryData<User>(keys.me, { ...previous, cursor: skin });
      }
      return { previous };
    },
    onError: (_error, _skin, ctx) => {
      if (ctx?.previous) qc.setQueryData(keys.me, ctx.previous);
      fail(t.lib.toast.cursorFailed);
    },
  });
}

/** Tasks grouped by status, each column in rank order. */
export function groupByStatus(tasks: Task[]): Record<Status, Task[]> {
  const out: Record<Status, Task[]> = {
    backlog: [],
    todo: [],
    in_progress: [],
    review: [],
    done: [],
  };
  for (const task of [...tasks].sort(byRank)) out[task.status].push(task);
  return out;
}
