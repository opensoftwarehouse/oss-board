import type { Invite, Label, Member, Task } from "@/lib/api/types";

/** Events the API publishes after every mutation. */
export type RealtimeEvent =
  | { type: "task.created"; task: Task }
  | { type: "task.updated"; task: Task }
  | { type: "task.deleted"; taskId: string; projectId: string }
  | { type: "label.created"; label: Label }
  | { type: "label.updated"; label: Label }
  | { type: "member.updated"; member: Member }
  | { type: "member.removed"; membershipId: string; workspaceId: string }
  | { type: "invite.created"; invite: Invite }
  | { type: "invite.revoked"; inviteId: string; workspaceId: string }
  | { type: "demo.reset" };

export type RealtimeHandler = (event: RealtimeEvent) => void;

/**
 * Topic-based pub/sub. The demo uses BroadcastChannel; the Rust API will use
 * a WebSocket implementation that must pass `realtime.contract.ts`.
 */
export interface Realtime {
  /** Fire and forget; delivery to other clients is asynchronous. */
  publish(topic: string, event: RealtimeEvent): void;
  /** Returns an unsubscribe function. */
  subscribe(topic: string, handler: RealtimeHandler): () => void;
  /** Releases the underlying connection. */
  close(): void;
}

export const topics = {
  project: (projectId: string) => `project:${projectId}`,
  workspace: (workspaceId: string) => `workspace:${workspaceId}`,
  /** Global events such as demo.reset */
  demo: "demo",
} as const;
