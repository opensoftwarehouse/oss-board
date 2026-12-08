import type {
  CreateInviteInput,
  CreateLabelInput,
  CreateTaskInput,
  Invite,
  Label,
  Member,
  Project,
  Role,
  Status,
  Task,
  UpdateLabelInput,
  UpdateTaskInput,
  User,
  Workspace,
} from "./types";

/**
 * The REST surface the Rust (Axum + sqlx) API will expose. The comment on each
 * method is the route it maps to. Every call may reject with `ApiError`.
 */
export interface ApiClient {
  /** GET /me */
  getMe(): Promise<User>;

  /** GET /workspaces */
  listWorkspaces(): Promise<Workspace[]>;
  /** GET /workspaces/:id/projects */
  listProjects(workspaceId: string): Promise<Project[]>;
  /** GET /workspaces/:id/labels */
  listLabels(workspaceId: string): Promise<Label[]>;
  /** POST /workspaces/:id/labels */
  createLabel(workspaceId: string, input: CreateLabelInput): Promise<Label>;
  /** PATCH /labels/:id */
  updateLabel(labelId: string, patch: UpdateLabelInput): Promise<Label>;

  /** GET /projects/:id/tasks, ordered by rank within each status */
  listTasks(projectId: string): Promise<Task[]>;
  /** GET /tasks/:id */
  getTask(taskId: string): Promise<Task>;
  /** POST /projects/:id/tasks */
  createTask(projectId: string, input: CreateTaskInput): Promise<Task>;
  /** PATCH /tasks/:id */
  updateTask(taskId: string, patch: UpdateTaskInput): Promise<Task>;
  /** POST /tasks/:id/move; changes only this task's status and rank */
  moveTask(taskId: string, status: Status, rank: string): Promise<Task>;
  /** DELETE /tasks/:id */
  deleteTask(taskId: string): Promise<void>;
  /**
   * POST /tasks/:id/restore, no body; undo for deleteTask. The server keeps
   * the deleted row, so id, number and rank come back as they were.
   */
  restoreTask(taskId: string): Promise<Task>;

  /** GET /workspaces/:id/members */
  listMembers(workspaceId: string): Promise<Member[]>;
  /** PATCH /memberships/:id */
  updateMemberRole(membershipId: string, role: Role): Promise<Member>;
  /** DELETE /memberships/:id */
  removeMember(membershipId: string): Promise<void>;

  /** GET /workspaces/:id/invites */
  listInvites(workspaceId: string): Promise<Invite[]>;
  /** POST /workspaces/:id/invites */
  createInvite(workspaceId: string, input: CreateInviteInput): Promise<Invite>;
  /** DELETE /invites/:id */
  revokeInvite(inviteId: string): Promise<void>;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Demo-only controls; the real API has no equivalent. */
export interface DemoControls {
  /** Restores the seed data and tells every tab to refetch. */
  resetDemo(): Promise<void>;
}
