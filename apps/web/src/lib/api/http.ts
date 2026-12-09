import { type ApiClient, ApiError } from "./client";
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

/** Refresh this long before `exp`, so a request never leaves with a token about to die in flight. */
const REFRESH_MARGIN_MS = 60_000;

export interface HttpApiOptions {
  /** Returns a fresh JWT, or null when the user is signed out. */
  getToken: () => Promise<string | null>;
  /** Called after a retried request still gets 401: the session is gone. */
  onUnauthorized: () => void;
  /**
   * Sent as `X-Client-Id`, so the realtime socket of this tab skips the echo
   * of its own writes, which it already applied optimistically (ADR 0003).
   */
  clientId?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

/** Reads `exp` (seconds) from a JWT payload; the server verifies it, we only schedule a refresh. */
function expiresAt(jwt: string): number | null {
  try {
    const payload = jwt.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Rust answers `{ status, code, message }`, but Axum's own rejections (bad
 * JSON, bad path) and proxy errors are plain text, so fall back to the raw body.
 */
async function toError(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => "");
  try {
    const body = JSON.parse(text) as { code?: unknown; message?: unknown };
    if (typeof body.code === "string" && typeof body.message === "string") {
      return new ApiError(res.status, body.code, body.message);
    }
  } catch {
    // not JSON
  }
  return new ApiError(res.status, "http", text || res.statusText);
}

const enc = encodeURIComponent;

/** `ApiClient` over REST: Next rewrites `/api/*` (except auth) to the Rust API. */
export class HttpApi implements ApiClient {
  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;
  private readonly now: () => number;
  private token: { value: string; expiresAt: number | null } | null = null;
  /** Shared, so a burst of requests on a cold cache asks for one token, not one each. */
  private pending: Promise<string | null> | null = null;

  constructor(private readonly options: HttpApiOptions) {
    this.baseUrl = options.baseUrl ?? "/api";
    // bound: calling a bare window.fetch reference throws "Illegal invocation"
    this.fetch = options.fetch ?? fetch.bind(globalThis);
    this.now = options.now ?? Date.now;
  }

  /**
   * The JWT, refreshed when close to expiry; the realtime socket signs in
   * with it. `fresh` drops the cached copy first: the socket refused it.
   */
  currentToken({ fresh }: { fresh: boolean }): Promise<string | null> {
    if (fresh) this.token = null;
    return this.bearer();
  }

  private async bearer(): Promise<string | null> {
    const cached = this.token;
    if (
      cached &&
      (cached.expiresAt === null ||
        cached.expiresAt - REFRESH_MARGIN_MS > this.now())
    ) {
      return cached.value;
    }
    this.pending ??= this.options
      .getToken()
      .then((value) => {
        this.token = value ? { value, expiresAt: expiresAt(value) } : null;
        return value;
      })
      .finally(() => {
        this.pending = null;
      });
    return this.pending;
  }

  /** Returns null without calling the server when there is no session: every route needs one. */
  private async send(method: string, path: string, body?: unknown) {
    const token = await this.bearer();
    if (!token) return null;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    // a file goes as it is; anything else as JSON
    const raw = body instanceof Blob;
    if (raw) headers["Content-Type"] = body.type || "application/octet-stream";
    else if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.options.clientId) headers["X-Client-Id"] = this.options.clientId;
    const res = await this.fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: raw || body === undefined ? body : JSON.stringify(body),
    });
    return { res, token };
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    as: "json" | "blob" = "json",
  ): Promise<T> {
    let sent = await this.send(method, path, body);
    if (sent?.res.status === 401) {
      // the token may have been revoked or the key rotated before exp: one
      // fresh try. Only drop the token this request used; a concurrent request
      // may already have replaced it with a good one.
      if (this.token?.value === sent.token) this.token = null;
      sent = await this.send(method, path, body);
    }
    if (!sent || sent.res.status === 401) {
      this.options.onUnauthorized();
      throw sent
        ? await toError(sent.res)
        : new ApiError(401, "unauthorized", "Sign in first");
    }
    const { res } = sent;
    if (!res.ok) throw await toError(res);
    if (res.status === 204) return undefined as T;
    if (as === "blob") return (await res.blob()) as T;
    try {
      return (await res.json()) as T;
    } catch {
      // a proxy or error page answering 200 with HTML must not surface as a SyntaxError
      throw new ApiError(
        res.status,
        "http",
        "The server sent a response that is not JSON",
      );
    }
  }

  getMe() {
    return this.request<User>("GET", "/me");
  }

  updateCursor(skin: CursorSkin) {
    return this.request<CursorSkin>("PATCH", "/me/cursor", skin);
  }

  listWorkspaces() {
    return this.request<Workspace[]>("GET", "/workspaces");
  }
  createWorkspace(input: CreateWorkspaceInput) {
    return this.request<Workspace>("POST", "/workspaces", input);
  }
  listProjects(workspaceId: string) {
    return this.request<Project[]>(
      "GET",
      `/workspaces/${enc(workspaceId)}/projects`,
    );
  }
  createProject(workspaceId: string, input: CreateProjectInput) {
    return this.request<Project>(
      "POST",
      `/workspaces/${enc(workspaceId)}/projects`,
      input,
    );
  }
  listLabels(workspaceId: string) {
    return this.request<Label[]>(
      "GET",
      `/workspaces/${enc(workspaceId)}/labels`,
    );
  }
  createLabel(workspaceId: string, input: CreateLabelInput) {
    return this.request<Label>(
      "POST",
      `/workspaces/${enc(workspaceId)}/labels`,
      input,
    );
  }
  updateLabel(labelId: string, patch: UpdateLabelInput) {
    return this.request<Label>("PATCH", `/labels/${enc(labelId)}`, patch);
  }
  deleteLabel(labelId: string) {
    return this.request<void>("DELETE", `/labels/${enc(labelId)}`);
  }
  restoreLabel(labelId: string) {
    return this.request<Label>("POST", `/labels/${enc(labelId)}/restore`);
  }
  uploadAttachment(taskId: string, file: File) {
    return this.request<Attachment>(
      "POST",
      `/tasks/${enc(taskId)}/attachments?name=${enc(file.name)}`,
      file,
    );
  }
  getAttachment(attachmentId: string) {
    return this.request<Blob>(
      "GET",
      `/attachments/${enc(attachmentId)}`,
      undefined,
      "blob",
    );
  }
  deleteAttachment(attachmentId: string) {
    return this.request<void>("DELETE", `/attachments/${enc(attachmentId)}`);
  }
  listLabelUsage(workspaceId: string) {
    return this.request<Record<string, number>>(
      "GET",
      `/workspaces/${enc(workspaceId)}/labels/usage`,
    );
  }
  listLabelTasks(labelId: string) {
    return this.request<Task[]>("GET", `/labels/${enc(labelId)}/tasks`);
  }

  listTasks(projectId: string) {
    return this.request<Task[]>("GET", `/projects/${enc(projectId)}/tasks`);
  }
  getTask(taskId: string) {
    return this.request<TaskDetail>("GET", `/tasks/${enc(taskId)}`);
  }
  createTask(projectId: string, input: CreateTaskInput) {
    return this.request<Task>(
      "POST",
      `/projects/${enc(projectId)}/tasks`,
      input,
    );
  }
  updateTask(taskId: string, patch: UpdateTaskInput) {
    return this.request<Task>("PATCH", `/tasks/${enc(taskId)}`, patch);
  }
  moveTask(taskId: string, status: Status, rank: string) {
    return this.request<Task>("POST", `/tasks/${enc(taskId)}/move`, {
      status,
      rank,
    });
  }
  deleteTask(taskId: string) {
    return this.request<void>("DELETE", `/tasks/${enc(taskId)}`);
  }
  restoreTask(taskId: string) {
    return this.request<Task>("POST", `/tasks/${enc(taskId)}/restore`);
  }

  listMembers(workspaceId: string) {
    return this.request<Member[]>(
      "GET",
      `/workspaces/${enc(workspaceId)}/members`,
    );
  }
  updateMemberRole(membershipId: string, role: Role) {
    return this.request<Member>("PATCH", `/memberships/${enc(membershipId)}`, {
      role,
    });
  }
  removeMember(membershipId: string) {
    return this.request<void>("DELETE", `/memberships/${enc(membershipId)}`);
  }

  listInvites(workspaceId: string) {
    return this.request<Invite[]>(
      "GET",
      `/workspaces/${enc(workspaceId)}/invites`,
    );
  }
  createInvite(workspaceId: string, input: CreateInviteInput) {
    return this.request<Invite>(
      "POST",
      `/workspaces/${enc(workspaceId)}/invites`,
      input,
    );
  }
  revokeInvite(inviteId: string) {
    return this.request<void>("DELETE", `/invites/${enc(inviteId)}`);
  }
  acceptInvite(token: string) {
    return this.request<Workspace>("POST", `/invites/${enc(token)}/accept`);
  }

  listAccessTokens() {
    return this.request<AccessToken[]>("GET", "/me/tokens");
  }
  createAccessToken(input: CreateAccessTokenInput) {
    return this.request<CreatedAccessToken>("POST", "/me/tokens", input);
  }
  revokeAccessToken(tokenId: string) {
    return this.request<void>("DELETE", `/me/tokens/${enc(tokenId)}`);
  }
}
