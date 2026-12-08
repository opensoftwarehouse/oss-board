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
import { byRank, rankAtEnd } from "@/lib/rank";
import { keys, removeTask, upsertLabel, upsertTask } from "./cache";
import { useServices } from "./context";
import type {
  CreateInviteInput,
  CreateLabelInput,
  CreateTaskInput,
  Label,
  Project,
  Role,
  Status,
  Task,
  UpdateLabelInput,
  UpdateTaskInput,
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

export function useTasks(projectId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.tasks(projectId ?? ""),
    queryFn: () => api.listTasks(projectId as string),
    enabled: !!projectId,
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

export function useInvites(workspaceId: string | undefined) {
  const { api } = useServices();
  return useQuery({
    queryKey: keys.invites(workspaceId ?? ""),
    queryFn: () => api.listInvites(workspaceId as string),
    enabled: !!workspaceId,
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

/**
 * Applies `apply` to the cached task right away and returns the context
 * needed to undo only that task if the server rejects the change.
 */
async function optimistic(
  qc: QueryClient,
  projectId: string,
  taskId: string,
  apply: (task: Task) => Task,
) {
  await qc.cancelQueries({ queryKey: keys.tasks(projectId) });
  const previous = findTask(qc, projectId, taskId);
  if (previous) {
    qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
      upsertTask(list, apply(previous)),
    );
  }
  return { previous };
}

function rollback(qc: QueryClient, projectId: string, previous?: Task) {
  if (previous) {
    qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
      upsertTask(list, previous),
    );
  }
}

/**
 * Takes only the server's version of a task this client just wrote. The
 * fields stay as the optimistic update left them (a newer local edit may be in
 * flight), but the version must advance, or a late event from another client,
 * older than this write, would pass as fresh and overwrite it.
 */
function acknowledge(qc: QueryClient, projectId: string, saved: Task) {
  const current = findTask(qc, projectId, saved.id);
  if (current && current.version < saved.version) {
    qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
      upsertTask(list, { ...current, version: saved.version }),
    );
  }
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
      await qc.cancelQueries({ queryKey: keys.tasks(projectId) });
      const list = qc.getQueryData<Task[]>(keys.tasks(projectId)) ?? [];
      const status = input.status ?? "backlog";
      const number = Math.max(0, ...list.map((t) => t.number)) + 1;
      const stamp = new Date().toISOString();
      const temp: Task = {
        id: `tmp_${++tempCounter}`,
        projectId,
        number,
        identifier: `${project?.key ?? ""}-${number}`,
        title: input.title.trim(),
        description: input.description ?? "",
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
      return { temp };
    },
    onSuccess: (task, _input, ctx) => {
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertTask(removeTask(list, ctx.temp.id), task),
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
    onMutate: ({ id, patch }) =>
      optimistic(qc, projectId, id, (task) => ({
        ...task,
        ...patch,
        updatedAt: new Date().toISOString(),
      })),
    onSuccess: (saved) => acknowledge(qc, projectId, saved),
    onError: (_error, _vars, ctx) => {
      rollback(qc, projectId, ctx?.previous);
      fail(t.lib.toast.updateFailed);
    },
  });
}

type MoveVars = { id: string; status: Status; rank: string };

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
    mutationFn: ({ id, status, rank }: MoveVars & { previous?: Task }) =>
      api.moveTask(id, status, rank),
    onSuccess: (saved) => acknowledge(qc, projectId, saved),
    onError: (_error, vars) => {
      rollback(qc, projectId, vars.previous);
      fail(t.lib.toast.moveFailed);
    },
  });
  const { mutate: run } = mutation;

  const mutate = useCallback(
    (vars: MoveVars) => {
      const previous = findTask(qc, projectId, vars.id);
      void qc.cancelQueries({ queryKey: keys.tasks(projectId) });
      if (previous) {
        qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
          upsertTask(list, {
            ...previous,
            status: vars.status,
            rank: vars.rank,
          }),
        );
      }
      run({ ...vars, previous });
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
      await qc.cancelQueries({ queryKey: keys.tasks(projectId) });
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertTask(list, task),
      );
    },
    // The restore is a new write: take the server's copy and its version
    onSuccess: (saved) => {
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertTask(list, saved),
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
      await qc.cancelQueries({ queryKey: keys.tasks(projectId) });
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        removeTask(list, task.id),
      );
    },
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
      qc.setQueryData<Task[]>(keys.tasks(projectId), (list) =>
        upsertTask(list, task),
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
    onError: (_error, _vars, ctx) => {
      qc.setQueryData(keys.labels(workspaceId), ctx?.previous);
      fail(t.lib.toast.labelFailed);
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
    onError: (_error, _vars, ctx) => {
      qc.setQueryData(keys.members(workspaceId), ctx?.previous);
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
    onError: (_error, _vars, ctx) => {
      qc.setQueryData(keys.members(workspaceId), ctx?.previous);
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
    onError: (_error, _vars, ctx) => {
      qc.setQueryData(keys.invites(workspaceId), ctx?.previous);
      fail(t.lib.toast.revokeFailed);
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
