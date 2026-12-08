import type { QueryClient } from "@tanstack/react-query";
import { byRank } from "@/lib/rank";
import type { RealtimeEvent } from "@/lib/realtime/types";
import type { Invite, Label, Member, Project, Task } from "./types";

export const keys = {
  me: ["me"] as const,
  workspaces: ["workspaces"] as const,
  projects: (workspaceId: string) => ["projects", workspaceId] as const,
  labels: (workspaceId: string) => ["labels", workspaceId] as const,
  tasks: (projectId: string) => ["tasks", projectId] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  invites: (workspaceId: string) => ["invites", workspaceId] as const,
};

/** Insert or replace by id, keeping the list in rank order. */
export function upsertTask(list: Task[] | undefined, task: Task): Task[] {
  if (!list) return [task];
  const next = list.some((t) => t.id === task.id)
    ? list.map((t) => (t.id === task.id ? task : t))
    : [...list, task];
  return next.sort(byRank);
}

export function removeTask(list: Task[] | undefined, taskId: string): Task[] {
  return (list ?? []).filter((t) => t.id !== taskId);
}

export function upsertMember(list: Member[] | undefined, member: Member) {
  if (!list) return [member];
  return list.some((m) => m.id === member.id)
    ? list.map((m) => (m.id === member.id ? member : m))
    : [...list, member];
}

export function upsertLabel(list: Label[] | undefined, label: Label) {
  if (!list) return [label];
  return list.some((l) => l.id === label.id)
    ? list.map((l) => (l.id === label.id ? label : l))
    : [...list, label];
}

export function upsertInvite(list: Invite[] | undefined, invite: Invite) {
  if (!list) return [invite];
  return list.some((i) => i.id === invite.id) ? list : [...list, invite];
}

/**
 * True when the cached copy of the task is at least as new as the event.
 * Transports may deliver late or out of order; applying such an event would
 * roll the board back to an older state (ADR 0003).
 */
function isStale(list: Task[] | undefined, taskId: string, version: number) {
  const cached = list?.find((t) => t.id === taskId);
  return cached !== undefined && version <= cached.version;
}

/**
 * Applies a realtime event to the cache in place. Lists that were never
 * loaded are left alone (there is nothing to patch and no reason to fetch).
 */
export function applyRealtimeEvent(qc: QueryClient, event: RealtimeEvent) {
  switch (event.type) {
    case "task.created":
    case "task.updated": {
      const key = keys.tasks(event.task.projectId);
      const list = qc.getQueryData<Task[]>(key);
      if (list && !isStale(list, event.task.id, event.version)) {
        qc.setQueryData<Task[]>(key, upsertTask(list, event.task));
      }
      return;
    }
    case "task.deleted": {
      const key = keys.tasks(event.projectId);
      const list = qc.getQueryData<Task[]>(key);
      if (list && !isStale(list, event.taskId, event.version)) {
        qc.setQueryData<Task[]>(key, removeTask(list, event.taskId));
      }
      return;
    }
    case "label.created":
    case "label.updated": {
      const key = keys.labels(event.label.workspaceId);
      if (qc.getQueryData(key)) {
        qc.setQueryData<Label[]>(key, (list) => upsertLabel(list, event.label));
      }
      return;
    }
    case "project.created": {
      const key = keys.projects(event.project.workspaceId);
      const list = qc.getQueryData<Project[]>(key);
      if (list && !list.some((p) => p.id === event.project.id)) {
        qc.setQueryData<Project[]>(key, [...list, event.project]);
      }
      return;
    }
    case "member.added":
    case "member.updated": {
      const key = keys.members(event.member.workspaceId);
      if (qc.getQueryData(key)) {
        qc.setQueryData<Member[]>(key, (list) =>
          upsertMember(list, event.member),
        );
      }
      return;
    }
    case "member.removed": {
      const key = keys.members(event.workspaceId);
      qc.setQueryData<Member[]>(key, (list) =>
        list?.filter((m) => m.id !== event.membershipId),
      );
      return;
    }
    case "invite.created": {
      const key = keys.invites(event.invite.workspaceId);
      if (qc.getQueryData(key)) {
        qc.setQueryData<Invite[]>(key, (list) =>
          upsertInvite(list, event.invite),
        );
      }
      return;
    }
    case "invite.revoked": {
      qc.setQueryData<Invite[]>(keys.invites(event.workspaceId), (list) =>
        list?.filter((i) => i.id !== event.inviteId),
      );
      return;
    }
    case "demo.reset": {
      // The one case that refetches: the whole database was replaced.
      void qc.invalidateQueries();
      return;
    }
  }
}
