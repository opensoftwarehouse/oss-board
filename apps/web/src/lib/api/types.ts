// Domain types. They mirror the JSON the future Rust (Axum + sqlx) API
// returns, so swapping the mock for a real client changes no call site.
// Timestamps are ISO-8601 strings, ids are opaque strings.

export const ROLES = ["owner", "admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = [
  "backlog",
  "todo",
  "in_progress",
  "review",
  "done",
] as const;
export type Status = (typeof STATUSES)[number];

export const PRIORITIES = ["none", "urgent", "high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type User = {
  id: string;
  name: string;
  /** GitHub login, without the @ */
  handle: string;
  /** GitHub avatar; null when GitHub sent none. No email: the API never stores it (ADR 0019) */
  avatarUrl: string | null;
  /** How their pointer looks on other people's boards; on GET /me only, null until picked (ADR 0023) */
  cursor?: CursorSkin | null;
};

export const CURSOR_SHAPES = ["arrow", "dot", "ring"] as const;
export type CursorShape = (typeof CURSOR_SHAPES)[number];
/** Fixed steps: a free size would let one cursor cover the cards. */
export const CURSOR_SIZES = ["s", "m", "l"] as const;
export type CursorSize = (typeof CURSOR_SIZES)[number];
export type CursorSkin = {
  color: LabelColor;
  shape: CursorShape;
  size: CursorSize;
};
export const DEFAULT_SKIN: CursorSkin = {
  color: "blue",
  shape: "arrow",
  size: "m",
};

export type Workspace = {
  id: string;
  /** URL segment, e.g. "oss-house" */
  slug: string;
  name: string;
  createdAt: string;
};

export type Membership = {
  id: string;
  workspaceId: string;
  userId: string;
  role: Role;
  joinedAt: string;
};

/** A membership joined with its user, as GET /workspaces/:id/members returns. */
export type Member = Membership & { user: User };

export type Project = {
  id: string;
  workspaceId: string;
  /** Uppercase task prefix, e.g. "OSS" */
  key: string;
  /** URL segment, the lowercase key */
  slug: string;
  name: string;
};

// Named hues, not raw colours: each theme decides how a hue renders, so a
// label stays legible on the night ground and on paper.
export const LABEL_COLORS = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "violet",
  "pink",
] as const;
export type LabelColor = (typeof LABEL_COLORS)[number];

export type Label = {
  id: string;
  workspaceId: string;
  name: string;
  color: LabelColor;
};

/**
 * A task as lists show it: every field a card, the board or the palette needs.
 * The description is left out so a board loads fast; see `TaskDetail`.
 */
export type Task = {
  id: string;
  projectId: string;
  /** Per-project sequence number */
  number: number;
  /** Display id: project key + number, e.g. "OSS-12" */
  identifier: string;
  title: string;
  status: Status;
  priority: Priority;
  labelIds: string[];
  assigneeId: string | null;
  /** Fractional-index string; orders tasks inside a status column */
  rank: string;
  /**
   * Bumped by the server on every write. A realtime event at or below the
   * version a client holds is stale and ignored (ADR 0003).
   */
  version: number;
  createdAt: string;
  updatedAt: string;
};

/** A task with its description, as GET /tasks/:id returns it. */
export type TaskDetail = Task & {
  /** Markdown */
  description: string;
  /** Images on the task, oldest first (ADR 0024) */
  attachments: Attachment[];
};

/** An image on a task. The bytes come from GET /attachments/:id. */
export type Attachment = {
  id: string;
  taskId: string;
  name: string;
  contentType: string;
  /** Bytes */
  size: number;
  createdAt: string;
};

/** What the API accepts (it reads the type from the bytes, ADR 0024). */
export const ATTACHMENT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;
export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
/** Per task; the API answers 409 `too_many` past it */
export const ATTACHMENT_MAX_COUNT = 20;

/**
 * Longest texts the API stores, in characters (`crates/api/src/routes/mod.rs`).
 * Past them it answers 422.
 */
export const TEXT_MAX = {
  name: 80,
  label: 60,
  title: 500,
  description: 100_000,
} as const;

/**
 * The card fields a write can change, as task.updated events carry them. The
 * description is never sent: it can be large, and an event must fit Postgres
 * NOTIFY's 8000 bytes (ADR 0003). The event flags it instead.
 */
export type TaskChanges = Partial<
  Pick<
    Task,
    | "title"
    | "status"
    | "priority"
    | "labelIds"
    | "assigneeId"
    | "rank"
    | "updatedAt"
  >
>;

export type Invite = {
  id: string;
  workspaceId: string;
  kind: "link" | "github";
  /** Set when kind is "github" */
  githubHandle: string | null;
  role: Exclude<Role, "owner">;
  token: string;
  createdAt: string;
  /** null: never expires. A GitHub invite never expires */
  expiresAt: string | null;
  /** null: no limit. A GitHub invite has 1 */
  maxUses: number | null;
  /** People who joined through it */
  uses: number;
};

export const TOKEN_SCOPES = ["read", "write"] as const;
export type TokenScope = (typeof TOKEN_SCOPES)[number];

/** A personal access token (ADR 0007). The secret is never part of it. */
export type AccessToken = {
  id: string;
  name: string;
  scope: TokenScope;
  createdAt: string;
  /** null: never expires */
  expiresAt: string | null;
  lastUsedAt: string | null;
};

/** The one response that carries a token's secret; the server keeps only its hash. */
export type CreatedAccessToken = { token: AccessToken; secret: string };

export type CreateWorkspaceInput = Pick<Workspace, "name" | "slug">;
export type CreateProjectInput = Pick<Project, "name" | "key">;
export type CreateAccessTokenInput = Pick<
  AccessToken,
  "name" | "scope" | "expiresAt"
>;

export type CreateTaskInput = {
  title: string;
  status?: Status;
  priority?: Priority;
  description?: string;
  labelIds?: string[];
  assigneeId?: string | null;
  /** Defaults to the end of the status column */
  rank?: string;
};

export type UpdateTaskInput = Partial<
  Pick<
    TaskDetail,
    "title" | "description" | "priority" | "labelIds" | "assigneeId" | "status"
  >
>;

export type CreateLabelInput = Pick<Label, "name" | "color">;
export type UpdateLabelInput = Partial<CreateLabelInput>;

/** The limits the invite form offers for a link. */
export const INVITE_LIMITS = {
  /** Hours until it expires; null never expires */
  expiresInHours: [24, 168, 720, null],
  /** null: no limit */
  maxUses: [1, 10, 30, null],
} as const;

/** What the server picks when a link invite names no limit. */
export const INVITE_DEFAULTS = { expiresInHours: 168, maxUses: null } as const;

export type CreateInviteInput = {
  kind: Invite["kind"];
  role: Invite["role"];
  githubHandle?: string;
  /**
   * Link invites only. Hours, not a date, so the server's clock decides when
   * it ends. Omitted: 7 days. null: never.
   */
  expiresInHours?: number | null;
  /** Link invites only. Omitted or null: no limit */
  maxUses?: number | null;
};
