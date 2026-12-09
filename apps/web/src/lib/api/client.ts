import type {
  AccessToken,
  Attachment,
  CreateAccessTokenInput,
  CreatedAccessToken,
  CreateInviteInput,
  CreateLabelInput,
  CreateProjectInput,
  CreateTaskInput,
  CreateWorkspaceInput,
  CursorSkin,
  Invite,
  Label,
  Member,
  Project,
  Role,
  Status,
  Task,
  TaskDetail,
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
  /** PATCH /me/cursor: how the caller's pointer looks to others (ADR 0023) */
  updateCursor(skin: CursorSkin): Promise<CursorSkin>;

  /** GET /workspaces */
  listWorkspaces(): Promise<Workspace[]>;
  /**
   * POST /workspaces; the caller becomes its owner. The server also checks
   * SIGNUP_ALLOWLIST (ADR 0008).
   */
  createWorkspace(input: CreateWorkspaceInput): Promise<Workspace>;
  /** GET /workspaces/:id/projects */
  listProjects(workspaceId: string): Promise<Project[]>;
  /** POST /workspaces/:id/projects; admins and owners */
  createProject(
    workspaceId: string,
    input: CreateProjectInput,
  ): Promise<Project>;
  /** GET /workspaces/:id/labels */
  listLabels(workspaceId: string): Promise<Label[]>;
  /** POST /workspaces/:id/labels */
  createLabel(workspaceId: string, input: CreateLabelInput): Promise<Label>;
  /** PATCH /labels/:id */
  updateLabel(labelId: string, patch: UpdateLabelInput): Promise<Label>;
  /**
   * DELETE /labels/:id. Tasks stop showing it; their links are kept, so
   * restoreLabel brings it back on every task it was on.
   */
  deleteLabel(labelId: string): Promise<void>;
  /** POST /labels/:id/restore, no body; undo for deleteLabel */
  restoreLabel(labelId: string): Promise<Label>;
  /** GET /workspaces/:id/labels/usage: live tasks per label id; unused labels are absent */
  listLabelUsage(workspaceId: string): Promise<Record<string, number>>;
  /** GET /labels/:id/tasks: the live tasks carrying it, most recently changed first */
  listLabelTasks(labelId: string): Promise<Task[]>;

  /** POST /tasks/:id/attachments?name=…, the image as the raw body */
  uploadAttachment(taskId: string, file: File): Promise<Attachment>;
  /** GET /attachments/:id: the image bytes */
  getAttachment(attachmentId: string): Promise<Blob>;
  /** DELETE /attachments/:id */
  deleteAttachment(attachmentId: string): Promise<void>;

  /** GET /projects/:id/tasks, ordered by rank within each status, without descriptions */
  listTasks(projectId: string): Promise<Task[]>;
  /** GET /tasks/:id, with the description */
  getTask(taskId: string): Promise<TaskDetail>;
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
  /**
   * POST /invites/:token/accept; joins the caller to the invite's workspace
   * with its role. A GitHub invite works only for that handle and is used up;
   * a link invite stays valid until revoked.
   */
  acceptInvite(token: string): Promise<Workspace>;

  /** GET /me/tokens */
  listAccessTokens(): Promise<AccessToken[]>;
  /** POST /me/tokens; the response is the only time the secret is shown */
  createAccessToken(input: CreateAccessTokenInput): Promise<CreatedAccessToken>;
  /** DELETE /me/tokens/:id */
  revokeAccessToken(tokenId: string): Promise<void>;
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
