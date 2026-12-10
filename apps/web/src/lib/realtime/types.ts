import type {
  Invite,
  Label,
  LabelColor,
  Member,
  Project,
  Task,
  TaskChanges,
} from "@/lib/api/types";

/** What happened, without the fields every event carries. */
export type RealtimeEventBody =
  // `version` is the task's version after the write. An update carries only
  // the card fields it changed and flags a new description, which keeps
  // events small enough for Postgres NOTIFY's 8000-byte payload (ADR 0003).
  | { type: "task.created"; version: number; task: Task }
  | {
      type: "task.updated";
      version: number;
      taskId: string;
      projectId: string;
      changes: TaskChanges;
      /** The description changed; whoever shows it fetches it again */
      descriptionChanged?: true;
    }
  | { type: "task.deleted"; version: number; taskId: string; projectId: string }
  /** Images were added or removed; whoever shows the task fetches it again */
  | { type: "task.attachments"; taskId: string; projectId: string }
  | {
      type: "label.created";
      label: Label;
      /** Undo of a delete: boards fetched meanwhile came without it */
      restored?: true;
    }
  | { type: "label.updated"; label: Label }
  | { type: "label.deleted"; labelId: string; workspaceId: string }
  | { type: "project.created"; project: Project }
  | { type: "member.added"; member: Member }
  | { type: "member.updated"; member: Member }
  | { type: "member.removed"; membershipId: string; workspaceId: string }
  // Without the link: every member hears the workspace topic, and only
  // people who manage members may read it (they fetch the list)
  | { type: "invite.created"; invite: Omit<Invite, "token"> }
  | { type: "invite.updated"; invite: Omit<Invite, "token"> }
  | { type: "invite.revoked"; inviteId: string; workspaceId: string }
  | { type: "demo.reset" };

/** Events the API publishes after every mutation (ADR 0003). */
export type RealtimeEvent = RealtimeEventBody & {
  /** Unique per event, so a client can drop one it has already applied. */
  id: string;
  /** The user who caused it. */
  actorId: string;
  /**
   * Set when the write came with an access token: the agent acting for
   * `actorId`, as it named itself (ADR 0022).
   */
  agent?: {
    name: string;
    color: LabelColor;
    /** The token owner's handle: the name is self-declared, this is not */
    owner: string;
  };
};

export type RealtimeHandler = (event: RealtimeEvent) => void;

/**
 * Topic-based pub/sub. The demo uses BroadcastChannel; the Rust API uses
 * `WebSocketRealtime`. Each must pass `realtime.contract.ts`.
 */
export interface Realtime {
  /** Fire and forget; delivery to other clients is asynchronous. */
  publish(topic: string, event: RealtimeEvent): void;
  /** Returns an unsubscribe function. */
  subscribe(topic: string, handler: RealtimeHandler): () => void;
  /** Releases the underlying connection. */
  close(): void;
  /**
   * Transports that can miss events (a socket that dropped, a server that
   * shed a slow client) call the listener then; the cache refetches. Returns
   * an unsubscribe function.
   */
  onResync?(listener: ResyncListener): () => void;
}

/** The topics whose data may have missed events; null: any of them. */
export type ResyncListener = (topics: readonly string[] | null) => void;

export const topics = {
  project: (projectId: string) => `project:${projectId}`,
  workspace: (workspaceId: string) => `workspace:${workspaceId}`,
  /** Global events such as demo.reset */
  demo: "demo",
} as const;
