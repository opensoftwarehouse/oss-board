import type { QueryClient } from "@tanstack/react-query";
import { byRank } from "@/lib/rank";
import type { RealtimeEvent } from "@/lib/realtime/types";
import type {
  Invite,
  Label,
  Member,
  Project,
  Task,
  TaskChanges,
  TaskDetail,
} from "./types";

export const keys = {
  me: ["me"] as const,
  workspaces: ["workspaces"] as const,
  projects: (workspaceId: string) => ["projects", workspaceId] as const,
  labels: (workspaceId: string) => ["labels", workspaceId] as const,
  /** Not under "labels": that key holds the list itself */
  labelUsage: (workspaceId: string) => ["labelUsage", workspaceId] as const,
  labelTasks: (labelId: string) => ["labelTasks", labelId] as const,
  /** An image's bytes; an id never changes them */
  attachment: (attachmentId: string) => ["attachment", attachmentId] as const,
  tasks: (projectId: string) => ["tasks", projectId] as const,
  /** One task with its description; not under "tasks", which holds lists */
  task: (taskId: string) => ["task", taskId] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  invites: (workspaceId: string) => ["invites", workspaceId] as const,
  /** The signed-in user's access tokens */
  tokens: ["tokens"] as const,
};

/**
 * Like `upsertTask`, but keeps a cached copy at least as new as `task`. For
 * server responses, which can land after an event that carried a later write.
 */
export function upsertFresh(list: Task[] | undefined, task: Task): Task[] {
  const cached = list?.find((t) => t.id === task.id);
  if (list && cached && task.version <= cached.version) return list;
  return upsertTask(list, task);
}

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
  return list.some((i) => i.id === invite.id)
    ? list.map((i) => (i.id === invite.id ? invite : i))
    : [...list, invite];
}

/**
 * Applies changes to one task in both places it may be cached: the project's
 * list (cards, so the description is dropped) and the task's own detail. A
 * copy at or past `version` is left alone; pass no version for an optimistic
 * edit, which keeps the copy's version until the server answers.
 */
export function patchTask(
  qc: QueryClient,
  projectId: string,
  taskId: string,
  changes: TaskChanges & { description?: string },
  version?: number,
) {
  const fresh = (copy: Task) => version === undefined || version > copy.version;
  const next = <T extends Task>(copy: T, fields: Partial<TaskDetail>): T => ({
    ...copy,
    ...fields,
    version: version ?? copy.version,
  });

  const { description: _, ...cardChanges } = changes;
  const list = qc.getQueryData<Task[]>(keys.tasks(projectId));
  const card = list?.find((t) => t.id === taskId);
  if (list && card && fresh(card)) {
    qc.setQueryData<Task[]>(
      keys.tasks(projectId),
      upsertTask(list, next(card, cardChanges)),
    );
  }
  const detail = qc.getQueryData<TaskDetail>(keys.task(taskId));
  if (detail && fresh(detail)) {
    qc.setQueryData<TaskDetail>(keys.task(taskId), next(detail, changes));
  }
}

/**
 * Applies a realtime event to the cache in place. Lists that were never
 * loaded are left alone (there is nothing to patch and no reason to fetch).
 */
/**
 * After a label is deleted or restored. The API hides deleted labels from
 * task lists, so a board fetched while it was gone lacks it, and the event
 * cannot say which cards had it. One of the few events that fetch (see
 * apps/web/AGENTS.md); only boards on screen refetch.
 */
export function refreshLabelUse(qc: QueryClient, workspaceId: string) {
  void qc.invalidateQueries({ queryKey: ["tasks"] });
  void qc.invalidateQueries({ queryKey: keys.labelUsage(workspaceId) });
}

export function applyRealtimeEvent(qc: QueryClient, event: RealtimeEvent) {
  switch (event.type) {
    case "task.created": {
      const key = keys.tasks(event.task.projectId);
      const list = qc.getQueryData<Task[]>(key);
      // Transports may deliver late or out of order (ADR 0003)
      if (list) qc.setQueryData<Task[]>(key, upsertFresh(list, event.task));
      return;
    }
    case "task.updated": {
      // An update to a task this client never had is dropped: it carries only
      // some fields. A reconnect refetches, which heals any such gap.
      patchTask(
        qc,
        event.projectId,
        event.taskId,
        event.changes,
        event.version,
      );
      if (event.descriptionChanged) {
        // The one task event that fetches: the text is not in the event.
        // Only an open panel refetches; a closed one is just marked stale.
        void qc.invalidateQueries({
          queryKey: keys.task(event.taskId),
          exact: true,
        });
      }
      return;
    }
    case "task.attachments": {
      // Same as a changed description: the list is not in the event
      void qc.invalidateQueries({
        queryKey: keys.task(event.taskId),
        exact: true,
      });
      return;
    }
    case "task.deleted": {
      const key = keys.tasks(event.projectId);
      const list = qc.getQueryData<Task[]>(key);
      const cached = list?.find((t) => t.id === event.taskId);
      // A copy newer than the delete was restored since; keep it
      if (list && cached && event.version > cached.version) {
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
      if (event.type === "label.created" && event.restored)
        refreshLabelUse(qc, event.label.workspaceId);
      return;
    }
    case "label.deleted": {
      // Tasks keep the id; cards skip labels they cannot find
      qc.setQueryData<Label[]>(keys.labels(event.workspaceId), (list) =>
        list?.filter((l) => l.id !== event.labelId),
      );
      // the cards need nothing; only the counts moved
      void qc.invalidateQueries({
        queryKey: keys.labelUsage(event.workspaceId),
      });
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
    case "invite.created":
    case "invite.updated": {
      // Events carry no link. A known invite keeps the one it has; a new one
      // made by someone else is fetched, by those who may read links at all.
      const key = keys.invites(event.invite.workspaceId);
      const list = qc.getQueryData<Invite[]>(key);
      if (!list) return;
      const known = list.find((i) => i.id === event.invite.id);
      if (known) {
        qc.setQueryData<Invite[]>(key, (l) =>
          upsertInvite(l, { ...event.invite, token: known.token }),
        );
      } else {
        void qc.invalidateQueries({ queryKey: key });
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
