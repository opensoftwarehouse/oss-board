import { byRank, rankAtEnd } from "@/lib/rank";
import {
  type Realtime,
  type RealtimeEventBody,
  topics,
} from "@/lib/realtime/types";
import { type ApiClient, ApiError, type DemoControls } from "./client";
import { can } from "./permissions";
import { createSeed, type DbState, type StoredTask } from "./seed";
import {
  type AccessToken,
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_COUNT,
  ATTACHMENT_TYPES,
  type Attachment,
  type CreateAccessTokenInput,
  type CreatedAccessToken,
  type CreateInviteInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type CreateWorkspaceInput,
  type CursorSkin,
  INVITE_DEFAULTS,
  type Invite,
  type Label,
  type Member,
  PRIORITIES,
  type Project,
  type Role,
  STATUSES,
  type Status,
  type Task,
  type TaskChanges,
  type TaskDetail,
  TEXT_MAX,
  TOKEN_SCOPES,
  type UpdateLabelInput,
  type UpdateTaskInput,
  type Workspace,
} from "./types";

/** Fields PATCH /tasks/:id accepts; anything else in the body is ignored. */
const EDITABLE = [
  "title",
  "status",
  "priority",
  "labelIds",
  "assigneeId",
] as const satisfies (keyof UpdateTaskInput)[];

/** Top-level app routes; mirrors RESERVED_SLUGS in crates/api/src/routes/workspaces.rs. */
export const RESERVED_SLUGS = ["api", "invite", "login", "new", "start"];

const isWhole = (n: number, min: number, max: number) =>
  Number.isInteger(n) && n >= min && n <= max;

/** An invite as events carry it: viewers hear them too, so no link. */
function withoutToken({ token: _, ...invite }: Invite) {
  return invite;
}

/** A 422 like the API's when `text` is longer than `max` characters. */
function fits(text: string, max: number, what: string) {
  if ([...text].length > max) {
    throw new ApiError(
      422,
      "invalid",
      `${what} is too long (at most ${max} characters)`,
    );
  }
}

/** Where the mock keeps its database between calls. */
export interface Persistence {
  read(): DbState | null;
  write(state: DbState): void;
  clear(): void;
}

export class MemoryPersistence implements Persistence {
  private state: DbState | null = null;
  read() {
    return this.state ? structuredClone(this.state) : null;
  }
  write(state: DbState) {
    this.state = structuredClone(state);
  }
  clear() {
    this.state = null;
  }
}

/**
 * localStorage, wrapped in try/catch: private windows, blocked site data and
 * quota errors must never break the demo. Falls back to memory when it throws.
 */
export class LocalStoragePersistence implements Persistence {
  private fallback = new MemoryPersistence();
  constructor(private key = "oss.demo.v1") {}

  read(): DbState | null {
    try {
      const raw = window.localStorage.getItem(this.key);
      if (raw) {
        const parsed = JSON.parse(raw) as DbState;
        if (parsed?.version === 3) return parsed;
      }
    } catch {
      // unavailable or corrupt: use the in-memory copy
    }
    return this.fallback.read();
  }

  write(state: DbState) {
    this.fallback.write(state);
    try {
      window.localStorage.setItem(this.key, JSON.stringify(state));
    } catch {
      // keep the in-memory copy only
    }
  }

  clear() {
    this.fallback.clear();
    try {
      window.localStorage.removeItem(this.key);
    } catch {
      // nothing to clear
    }
  }
}

export type MockApiOptions = {
  persistence?: Persistence;
  realtime?: Realtime;
  /** Artificial latency per call; the default makes optimistic updates visible. */
  latencyMs?: number;
  now?: () => Date;
  newId?: () => string;
};

type Result<T> = {
  value: T;
  events: [topic: string, event: RealtimeEventBody][];
};

/**
 * In-memory implementation of the API, seeded with demo data. The database is
 * re-read from persistence on every call, so several tabs sharing one
 * localStorage stay consistent, the way several clients share one server.
 */
export class MockApi implements ApiClient, DemoControls {
  private persistence: Persistence;
  private realtime: Realtime | undefined;
  private latencyMs: number;
  private now: () => Date;
  private newId: () => string;
  private failures = new Set<string>();
  /** Images live in memory only: localStorage could not hold them (ADR 0024) */
  private files = new Map<string, { meta: Attachment; blob: Blob }>();

  constructor(options: MockApiOptions = {}) {
    this.persistence = options.persistence ?? new MemoryPersistence();
    this.realtime = options.realtime;
    this.latencyMs = options.latencyMs ?? 120;
    this.now = options.now ?? (() => new Date());
    this.newId = options.newId ?? (() => crypto.randomUUID().slice(0, 8));
  }

  /** Make the next call to `method` reject; for tests and the error state. */
  failNext(method: keyof ApiClient | "any" = "any") {
    this.failures.add(method);
  }

  setLatency(ms: number) {
    this.latencyMs = ms;
  }

  // ---- plumbing ---------------------------------------------------------

  private load(): DbState {
    const stored = this.persistence.read();
    if (stored) return stored;
    const seed = createSeed();
    this.persistence.write(seed);
    return seed;
  }

  private async wait(method: string) {
    if (this.latencyMs > 0) {
      await new Promise((r) => setTimeout(r, this.latencyMs));
    }
    for (const key of [method, "any"]) {
      if (this.failures.delete(key)) {
        throw new ApiError(500, "internal", `Simulated failure in ${method}`);
      }
    }
  }

  private async read<T>(method: string, fn: (db: DbState) => T): Promise<T> {
    await this.wait(method);
    return structuredClone(fn(this.load()));
  }

  private async write<T>(
    method: string,
    fn: (db: DbState) => Result<T>,
  ): Promise<T> {
    await this.wait(method);
    const db = this.load();
    const { value, events } = fn(db);
    this.persistence.write(db);
    for (const [topic, body] of events) this.publish(db, topic, body);
    return structuredClone(value);
  }

  private publish(db: DbState, topic: string, body: RealtimeEventBody) {
    this.realtime?.publish(topic, {
      ...body,
      id: `e_${this.newId()}`,
      actorId: db.meId,
    });
  }

  private roleIn(db: DbState, workspaceId: string): Role | null {
    return (
      db.memberships.find(
        (m) => m.workspaceId === workspaceId && m.userId === db.meId,
      )?.role ?? null
    );
  }

  private requireRole(
    db: DbState,
    workspaceId: string,
    allowed: (role: Role) => boolean,
  ): Role {
    const role = this.roleIn(db, workspaceId);
    // 404 like the API (crates/api/src/access.rs): ids of other workspaces
    // reveal nothing, not even that they exist
    if (!role) throw new ApiError(404, "not_found", "Workspace not found");
    if (!allowed(role))
      throw new ApiError(403, "forbidden", `Role ${role} cannot do this`);
    return role;
  }

  /** A task that is not deleted; deleted ones 404 like the real API. */
  private taskOrThrow(db: DbState, id: string): StoredTask {
    const task = db.tasks.find((t) => t.id === id && !t.deletedAt);
    if (!task) throw new ApiError(404, "not_found", `Task ${id} not found`);
    return task;
  }

  /**
   * The task as GET /tasks/:id returns it, without storage-only fields. Links
   * to deleted labels stay stored, for Undo, but are not shown.
   */
  private detail(
    db: DbState,
    { deletedAt: _, ...task }: StoredTask,
  ): Omit<TaskDetail, "attachments"> {
    const hidden = new Set(
      db.labels.filter((l) => l.deletedAt).map((l) => l.id),
    );
    return { ...task, labelIds: task.labelIds.filter((id) => !hidden.has(id)) };
  }

  /** The task as lists and write responses return it: no description. */
  private card(db: DbState, task: StoredTask): Task {
    const { description: _, ...card } = this.detail(db, task);
    return card;
  }

  private liveTasks(db: DbState, projectId: string): StoredTask[] {
    return db.tasks.filter((t) => t.projectId === projectId && !t.deletedAt);
  }

  private workspaceOfTask(db: DbState, task: Task): string {
    const project = db.projects.find((p) => p.id === task.projectId);
    if (!project) throw new ApiError(404, "not_found", "Project not found");
    return project.workspaceId;
  }

  private memberView(db: DbState, id: string): Member {
    const membership = db.memberships.find((m) => m.id === id);
    const user = db.users.find((u) => u.id === membership?.userId);
    if (!membership || !user)
      throw new ApiError(404, "not_found", "Member not found");
    return { ...membership, user };
  }

  // ---- reads ------------------------------------------------------------

  updateCursor(skin: CursorSkin) {
    return this.write("updateCursor", (db) => {
      const me = db.users.find((u) => u.id === db.meId);
      if (!me) throw new ApiError(401, "unauthorized", "No session");
      me.cursor = { ...skin };
      // only the owner sees it here; others get it with the pointer itself
      return { value: { ...skin }, events: [] };
    });
  }

  getMe() {
    return this.read("getMe", (db) => {
      const me = db.users.find((u) => u.id === db.meId);
      if (!me) throw new ApiError(401, "unauthorized", "No session");
      return me;
    });
  }

  listWorkspaces() {
    return this.read("listWorkspaces", (db) =>
      db.workspaces.filter((w) => this.roleIn(db, w.id)),
    );
  }

  listProjects(workspaceId: string) {
    return this.read("listProjects", (db) =>
      db.projects.filter((p) => p.workspaceId === workspaceId),
    );
  }

  listLabels(workspaceId: string) {
    return this.read("listLabels", (db) =>
      db.labels
        .filter((l) => l.workspaceId === workspaceId && !l.deletedAt)
        .map(({ deletedAt: _, ...label }) => label),
    );
  }

  listLabelUsage(workspaceId: string) {
    return this.read("listLabelUsage", (db) => {
      const live = new Set(
        db.labels
          .filter((l) => l.workspaceId === workspaceId && !l.deletedAt)
          .map((l) => l.id),
      );
      const usage: Record<string, number> = {};
      for (const task of db.tasks) {
        if (task.deletedAt) continue;
        for (const id of task.labelIds)
          if (live.has(id)) usage[id] = (usage[id] ?? 0) + 1;
      }
      return usage;
    });
  }

  listLabelTasks(labelId: string) {
    return this.read("listLabelTasks", (db) => {
      const label = db.labels.find((l) => l.id === labelId && !l.deletedAt);
      if (!label) throw new ApiError(404, "not_found", "Label not found");
      return db.tasks
        .filter((t) => !t.deletedAt && t.labelIds.includes(labelId))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((t) => this.card(db, t));
    });
  }

  listTasks(projectId: string) {
    return this.read("listTasks", (db) =>
      this.liveTasks(db, projectId)
        .map((t) => this.card(db, t))
        .sort(byRank),
    );
  }

  getTask(taskId: string) {
    return this.read("getTask", (db) => ({
      ...this.detail(db, this.taskOrThrow(db, taskId)),
      attachments: [...this.files.values()]
        .map((f) => f.meta)
        .filter((a) => a.taskId === taskId),
    }));
  }

  uploadAttachment(taskId: string, file: File) {
    return this.write("uploadAttachment", (db) => {
      const task = this.taskOrThrow(db, taskId);
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      if (file.size > ATTACHMENT_MAX_BYTES)
        throw new ApiError(413, "too_large", "Images can be up to 5 MB");
      if (!(ATTACHMENT_TYPES as readonly string[]).includes(file.type))
        throw new ApiError(
          422,
          "invalid",
          "Only PNG, JPEG, WebP and GIF images",
        );
      const stored = [...this.files.values()].filter(
        (f) => f.meta.taskId === taskId,
      ).length;
      if (stored >= ATTACHMENT_MAX_COUNT)
        throw new ApiError(
          409,
          "too_many",
          "A task holds up to 20 images; remove one first",
        );
      const meta: Attachment = {
        id: `a_${this.newId()}`,
        taskId,
        name: file.name || "image",
        contentType: file.type,
        size: file.size,
        createdAt: this.now().toISOString(),
      };
      this.files.set(meta.id, { meta, blob: file });
      return { value: meta, events: [this.imagesChanged(task)] };
    });
  }

  private imagesChanged(task: StoredTask): Result<unknown>["events"][number] {
    return [
      topics.project(task.projectId),
      { type: "task.attachments", taskId: task.id, projectId: task.projectId },
    ];
  }

  getAttachment(attachmentId: string) {
    return this.read("getAttachment", () => {
      const file = this.files.get(attachmentId);
      if (!file) throw new ApiError(404, "not_found", "Attachment not found");
      return file.blob;
    });
  }

  deleteAttachment(attachmentId: string) {
    return this.write("deleteAttachment", (db) => {
      const file = this.files.get(attachmentId);
      if (!file) throw new ApiError(404, "not_found", "Attachment not found");
      const task = this.taskOrThrow(db, file.meta.taskId);
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      this.files.delete(attachmentId);
      return { value: undefined, events: [this.imagesChanged(task)] };
    });
  }

  listMembers(workspaceId: string) {
    return this.read("listMembers", (db) =>
      db.memberships
        .filter((m) => m.workspaceId === workspaceId)
        .map((m) => this.memberView(db, m.id)),
    );
  }

  listInvites(workspaceId: string) {
    return this.read("listInvites", (db) => {
      // the links can make their holder an admin: managers only, like the API
      this.requireRole(db, workspaceId, can.manageMembers);
      return db.invites.filter(
        (i) => i.workspaceId === workspaceId && !this.expired(i),
      );
    });
  }

  private expired(invite: Invite) {
    return (
      invite.expiresAt !== null && invite.expiresAt <= this.now().toISOString()
    );
  }

  // ---- workspaces and projects -----------------------------------------

  createWorkspace(input: CreateWorkspaceInput) {
    return this.write("createWorkspace", (db) => {
      const name = input.name.trim();
      if (!name) throw new ApiError(422, "invalid", "A workspace needs a name");
      fits(name, TEXT_MAX.name, "Name");
      if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(input.slug)) {
        throw new ApiError(422, "invalid", "Use lowercase letters, digits, -");
      }
      if (
        RESERVED_SLUGS.includes(input.slug) ||
        db.workspaces.some((w) => w.slug === input.slug)
      ) {
        throw new ApiError(409, "taken", "That URL is taken");
      }
      const stamp = this.now().toISOString();
      const workspace: Workspace = {
        id: `w_${this.newId()}`,
        slug: input.slug,
        name,
        createdAt: stamp,
      };
      db.workspaces.push(workspace);
      db.memberships.push({
        id: `m_${this.newId()}`,
        workspaceId: workspace.id,
        userId: db.meId,
        role: "owner",
        joinedAt: stamp,
      });
      // Nobody else can be subscribed to a workspace that did not exist
      return { value: workspace, events: [] };
    });
  }

  createProject(workspaceId: string, input: CreateProjectInput) {
    return this.write("createProject", (db) => {
      this.requireRole(db, workspaceId, can.manageProjects);
      const name = input.name.trim();
      const key = input.key.trim().toUpperCase();
      if (!name) throw new ApiError(422, "invalid", "A project needs a name");
      fits(name, TEXT_MAX.name, "Name");
      if (!/^[A-Z][A-Z0-9]{1,9}$/.test(key)) {
        throw new ApiError(422, "invalid", "Use 2 to 10 letters or digits");
      }
      if (
        db.projects.some((p) => p.workspaceId === workspaceId && p.key === key)
      ) {
        throw new ApiError(409, "taken", `Key ${key} is taken`);
      }
      const project: Project = {
        id: `p_${this.newId()}`,
        workspaceId,
        key,
        slug: key.toLowerCase(),
        name,
      };
      db.projects.push(project);
      db.counters[project.id] = 0;
      return {
        value: project,
        events: [
          [topics.workspace(workspaceId), { type: "project.created", project }],
        ],
      };
    });
  }

  // ---- tasks ------------------------------------------------------------

  createTask(projectId: string, input: CreateTaskInput) {
    return this.write("createTask", (db) => {
      const project = db.projects.find((p) => p.id === projectId);
      if (!project) throw new ApiError(404, "not_found", "Project not found");
      this.requireRole(db, project.workspaceId, can.editTasks);
      const title = input.title.trim();
      if (!title) throw new ApiError(422, "invalid", "Title is required");
      fits(title, TEXT_MAX.title, "Title");
      fits(input.description ?? "", TEXT_MAX.description, "Description");

      const status = input.status ?? "backlog";
      const column = this.liveTasks(db, projectId).filter(
        (t) => t.status === status,
      );
      const number = (db.counters[projectId] ?? 0) + 1;
      db.counters[projectId] = number;
      const stamp = this.now().toISOString();
      const task: StoredTask = {
        id: `t_${this.newId()}`,
        projectId,
        number,
        identifier: `${project.key}-${number}`,
        title,
        description: input.description ?? "",
        status,
        priority: input.priority ?? "none",
        labelIds: input.labelIds ?? [],
        assigneeId: input.assigneeId ?? null,
        rank: input.rank ?? rankAtEnd(column),
        version: 1,
        createdAt: stamp,
        updatedAt: stamp,
      };
      db.tasks.push(task);
      const card = this.card(db, task);
      return {
        value: card,
        events: [
          [
            topics.project(projectId),
            { type: "task.created", version: task.version, task: card },
          ],
        ],
      };
    });
  }

  updateTask(taskId: string, patch: UpdateTaskInput) {
    return this.write("updateTask", (db) => {
      const task = this.taskOrThrow(db, taskId);
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      if (patch.title !== undefined && !patch.title.trim()) {
        throw new ApiError(422, "invalid", "Title is required");
      }
      fits(patch.title?.trim() ?? "", TEXT_MAX.title, "Title");
      fits(patch.description ?? "", TEXT_MAX.description, "Description");
      if (patch.status && !STATUSES.includes(patch.status)) {
        throw new ApiError(422, "invalid", "Unknown status");
      }
      if (patch.priority && !PRIORITIES.includes(patch.priority)) {
        throw new ApiError(422, "invalid", "Unknown priority");
      }
      // Only known fields, so the event lists exactly what changed
      const changes: TaskChanges = { updatedAt: this.now().toISOString() };
      for (const field of EDITABLE) {
        if (patch[field] !== undefined)
          Object.assign(changes, { [field]: patch[field] });
      }
      if (changes.title !== undefined) changes.title = changes.title.trim();
      // The description goes to storage only; the event just flags it
      const descriptionChanged = patch.description !== undefined;
      if (descriptionChanged) task.description = patch.description as string;
      // links to deleted labels survive a label edit, as on the API
      const hidden = task.labelIds.filter(
        (id) => db.labels.find((l) => l.id === id)?.deletedAt,
      );
      const result = this.changed(db, task, changes, descriptionChanged);
      if (changes.labelIds)
        task.labelIds = [...new Set([...changes.labelIds, ...hidden])];
      return result;
    });
  }

  moveTask(taskId: string, status: Status, rank: string) {
    return this.write("moveTask", (db) => {
      const task = this.taskOrThrow(db, taskId);
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      if (!STATUSES.includes(status)) {
        throw new ApiError(422, "invalid", "Unknown status");
      }
      return this.changed(db, task, {
        status,
        rank,
        updatedAt: this.now().toISOString(),
      });
    });
  }

  /** Applies a write to a task and announces only the fields it changed. */
  private changed(
    db: DbState,
    task: StoredTask,
    changes: TaskChanges,
    descriptionChanged = false,
  ): Result<Task> {
    Object.assign(task, changes);
    task.version += 1;
    return {
      value: this.card(db, task),
      events: [
        [
          topics.project(task.projectId),
          {
            type: "task.updated",
            version: task.version,
            taskId: task.id,
            projectId: task.projectId,
            changes,
            ...(descriptionChanged && { descriptionChanged: true as const }),
          },
        ],
      ],
    };
  }

  deleteTask(taskId: string) {
    return this.write("deleteTask", (db) => {
      const task = db.tasks.find((t) => t.id === taskId);
      if (!task) {
        throw new ApiError(404, "not_found", `Task ${taskId} not found`);
      }
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      // Two tabs deleting the same task both succeed; the second changes nothing
      if (task.deletedAt) return { value: undefined, events: [] };
      const stamp = this.now().toISOString();
      Object.assign(task, {
        deletedAt: stamp,
        version: task.version + 1,
        updatedAt: stamp,
      });
      return {
        value: undefined,
        events: [
          [
            topics.project(task.projectId),
            {
              type: "task.deleted",
              version: task.version,
              taskId,
              projectId: task.projectId,
            },
          ],
        ],
      };
    });
  }

  restoreTask(taskId: string) {
    return this.write("restoreTask", (db) => {
      const task = db.tasks.find((t) => t.id === taskId);
      if (!task)
        throw new ApiError(404, "not_found", `Task ${taskId} not found`);
      this.requireRole(db, this.workspaceOfTask(db, task), can.editTasks);
      // Restoring twice (two tabs pressing Undo) is not an error
      if (!task.deletedAt) return { value: this.card(db, task), events: [] };
      delete task.deletedAt;
      task.version += 1;
      task.updatedAt = this.now().toISOString();
      const card = this.card(db, task);
      return {
        value: card,
        events: [
          [
            topics.project(task.projectId),
            { type: "task.created", version: task.version, task: card },
          ],
        ],
      };
    });
  }

  // ---- labels ---------------------------------------------------------

  createLabel(workspaceId: string, input: CreateLabelInput) {
    return this.write("createLabel", (db) => {
      this.requireRole(db, workspaceId, can.editTasks);
      const name = input.name.trim();
      if (!name) throw new ApiError(422, "invalid", "A label needs a name");
      fits(name, TEXT_MAX.label, "Name");
      const label: Label = {
        id: `l_${this.newId()}`,
        workspaceId,
        name,
        color: input.color,
      };
      db.labels.push(label);
      return {
        value: label,
        events: [
          [topics.workspace(workspaceId), { type: "label.created", label }],
        ],
      };
    });
  }

  updateLabel(labelId: string, patch: UpdateLabelInput) {
    return this.write("updateLabel", (db) => {
      const label = db.labels.find((l) => l.id === labelId && !l.deletedAt);
      if (!label) throw new ApiError(404, "not_found", "Label not found");
      this.requireRole(db, label.workspaceId, can.editTasks);
      if (patch.name !== undefined) {
        const name = patch.name.trim();
        if (!name) throw new ApiError(422, "invalid", "A label needs a name");
        fits(name, TEXT_MAX.label, "Name");
        label.name = name;
      }
      if (patch.color) label.color = patch.color;
      return {
        value: label,
        events: [
          [
            topics.workspace(label.workspaceId),
            { type: "label.updated", label },
          ],
        ],
      };
    });
  }

  deleteLabel(labelId: string) {
    return this.write("deleteLabel", (db) => {
      const label = db.labels.find((l) => l.id === labelId);
      if (!label) throw new ApiError(404, "not_found", "Label not found");
      this.requireRole(db, label.workspaceId, can.editTasks);
      // Two tabs deleting the same label both succeed; the second changes nothing
      if (label.deletedAt) return { value: undefined, events: [] };
      label.deletedAt = this.now().toISOString();
      const { workspaceId } = label;
      return {
        value: undefined,
        events: [
          [
            topics.workspace(workspaceId),
            { type: "label.deleted", labelId, workspaceId },
          ],
        ],
      };
    });
  }

  restoreLabel(labelId: string) {
    return this.write("restoreLabel", (db) => {
      const stored = db.labels.find((l) => l.id === labelId);
      if (!stored) throw new ApiError(404, "not_found", "Label not found");
      this.requireRole(db, stored.workspaceId, can.editTasks);
      const wasDeleted = Boolean(stored.deletedAt);
      delete stored.deletedAt;
      const label: Label = { ...stored };
      return {
        value: label,
        // clients dropped it on delete, so it comes back as a new label
        events: wasDeleted
          ? [
              [
                topics.workspace(label.workspaceId),
                { type: "label.created", label, restored: true },
              ],
            ]
          : [],
      };
    });
  }

  // ---- members and invites ---------------------------------------------

  updateMemberRole(membershipId: string, role: Role) {
    return this.write("updateMemberRole", (db) => {
      const membership = db.memberships.find((m) => m.id === membershipId);
      if (!membership) throw new ApiError(404, "not_found", "Member not found");
      const actor = this.requireRole(
        db,
        membership.workspaceId,
        can.manageMembers,
      );
      if (
        !can.changeMember(actor, membership.role) ||
        !can.assignableRoles(actor).includes(role)
      ) {
        throw new ApiError(
          403,
          "forbidden",
          `Role ${actor} cannot assign ${role}`,
        );
      }
      if (membership.role === "owner" && role !== "owner") {
        const owners = db.memberships.filter(
          (m) => m.workspaceId === membership.workspaceId && m.role === "owner",
        );
        if (owners.length < 2) {
          throw new ApiError(409, "last_owner", "A workspace needs an owner");
        }
      }
      membership.role = role;
      const member = this.memberView(db, membershipId);
      return {
        value: member,
        events: [
          [
            topics.workspace(membership.workspaceId),
            { type: "member.updated", member },
          ],
        ],
      };
    });
  }

  removeMember(membershipId: string) {
    return this.write("removeMember", (db) => {
      const membership = db.memberships.find((m) => m.id === membershipId);
      if (!membership) throw new ApiError(404, "not_found", "Member not found");
      const actor = this.requireRole(
        db,
        membership.workspaceId,
        can.manageMembers,
      );
      if (!can.changeMember(actor, membership.role)) {
        throw new ApiError(
          403,
          "forbidden",
          `Role ${actor} cannot remove ${membership.role}`,
        );
      }
      if (membership.role === "owner") {
        throw new ApiError(409, "last_owner", "Transfer ownership first");
      }
      db.memberships = db.memberships.filter((m) => m.id !== membershipId);
      return {
        value: undefined,
        events: [
          [
            topics.workspace(membership.workspaceId),
            {
              type: "member.removed",
              membershipId,
              workspaceId: membership.workspaceId,
            },
          ],
        ],
      };
    });
  }

  createInvite(workspaceId: string, input: CreateInviteInput) {
    return this.write("createInvite", (db) => {
      this.requireRole(db, workspaceId, can.manageMembers);
      const handle = input.githubHandle?.trim().replace(/^@/, "") ?? "";
      if (input.kind === "github" && !/^[A-Za-z0-9-]{1,39}$/.test(handle)) {
        throw new ApiError(422, "invalid", "Enter a valid GitHub username");
      }
      const link = input.kind === "link";
      // undefined takes the default; null is an explicit "never" / "no limit"
      const hours = link
        ? input.expiresInHours === undefined
          ? INVITE_DEFAULTS.expiresInHours
          : input.expiresInHours
        : null;
      const maxUses = link ? (input.maxUses ?? INVITE_DEFAULTS.maxUses) : 1;
      if (hours !== null && !isWhole(hours, 1, 24 * 365)) {
        throw new ApiError(422, "invalid", "Expiry must be 1 hour to 1 year");
      }
      if (maxUses !== null && !isWhole(maxUses, 1, 1000)) {
        throw new ApiError(422, "invalid", "Uses must be 1 to 1000");
      }
      const now = this.now();
      const invite: Invite = {
        id: `i_${this.newId()}`,
        workspaceId,
        kind: input.kind,
        githubHandle: link ? null : handle,
        role: input.role,
        token: `${this.newId()}${this.newId()}`,
        createdAt: now.toISOString(),
        expiresAt:
          hours === null
            ? null
            : new Date(now.getTime() + hours * 3_600_000).toISOString(),
        maxUses,
        uses: 0,
      };
      db.invites.push(invite);
      return {
        value: invite,
        events: [
          [
            topics.workspace(workspaceId),
            { type: "invite.created", invite: withoutToken(invite) },
          ],
        ],
      };
    });
  }

  revokeInvite(inviteId: string) {
    return this.write("revokeInvite", (db) => {
      const invite = db.invites.find((i) => i.id === inviteId);
      if (!invite) throw new ApiError(404, "not_found", "Invite not found");
      this.requireRole(db, invite.workspaceId, can.manageMembers);
      db.invites = db.invites.filter((i) => i.id !== inviteId);
      return {
        value: undefined,
        events: [
          [
            topics.workspace(invite.workspaceId),
            {
              type: "invite.revoked",
              inviteId,
              workspaceId: invite.workspaceId,
            },
          ],
        ],
      };
    });
  }

  acceptInvite(token: string) {
    return this.write("acceptInvite", (db) => {
      const invite = db.invites.find((i) => i.token === token);
      if (!invite) throw new ApiError(404, "not_found", "Invite not found");
      if (this.expired(invite)) {
        throw new ApiError(410, "expired", "This invite has expired");
      }
      const workspace = db.workspaces.find((w) => w.id === invite.workspaceId);
      const me = db.users.find((u) => u.id === db.meId);
      if (!workspace || !me) {
        throw new ApiError(404, "not_found", "Workspace not found");
      }
      if (
        invite.kind === "github" &&
        invite.githubHandle?.toLowerCase() !== me.handle.toLowerCase()
      ) {
        throw new ApiError(403, "forbidden", "This invite is for someone else");
      }
      const topic = topics.workspace(workspace.id);
      const events: Result<Workspace>["events"] = [];
      // Opening the link again must not add a second membership or a use
      const joins = !this.roleIn(db, workspace.id);
      if (joins) {
        const membership = {
          id: `m_${this.newId()}`,
          workspaceId: workspace.id,
          userId: me.id,
          role: invite.role,
          joinedAt: this.now().toISOString(),
        };
        db.memberships.push(membership);
        invite.uses += 1;
        events.push([
          topic,
          { type: "member.added", member: { ...membership, user: me } },
        ]);
      }
      // A GitHub invite is for one person: used up once they open it, even
      // when they were already in, so it does not wait in the list forever
      const usedUp =
        invite.kind === "github" ||
        (invite.maxUses !== null && invite.uses >= invite.maxUses);
      if (joins && !usedUp) {
        events.push([
          topic,
          { type: "invite.updated", invite: withoutToken(invite) },
        ]);
      }
      if (usedUp) {
        db.invites = db.invites.filter((i) => i.id !== invite.id);
        events.push([
          topic,
          {
            type: "invite.revoked",
            inviteId: invite.id,
            workspaceId: workspace.id,
          },
        ]);
      }
      return { value: workspace, events };
    });
  }

  // ---- access tokens ----------------------------------------------------

  listAccessTokens() {
    return this.read("listAccessTokens", (db) =>
      db.accessTokens
        .filter((t) => t.userId === db.meId)
        .map(({ userId: _, ...token }) => token),
    );
  }

  createAccessToken(input: CreateAccessTokenInput) {
    return this.write<CreatedAccessToken>("createAccessToken", (db) => {
      const name = input.name.trim();
      if (!name) throw new ApiError(422, "invalid", "A token needs a name");
      fits(name, TEXT_MAX.name, "Name");
      if (!TOKEN_SCOPES.includes(input.scope)) {
        throw new ApiError(422, "invalid", "Unknown scope");
      }
      const token: AccessToken = {
        id: `pat_${this.newId()}`,
        name,
        scope: input.scope,
        createdAt: this.now().toISOString(),
        expiresAt: input.expiresAt,
        lastUsedAt: null,
      };
      db.accessTokens.push({ ...token, userId: db.meId });
      const bytes = crypto.getRandomValues(new Uint8Array(24));
      const secret = `oss_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
      // Private to its owner: nothing to publish
      return { value: { token, secret }, events: [] };
    });
  }

  revokeAccessToken(tokenId: string) {
    return this.write("revokeAccessToken", (db) => {
      // Someone else's token is reported missing, not forbidden, so ids leak nothing
      const mine = db.accessTokens.some(
        (t) => t.id === tokenId && t.userId === db.meId,
      );
      if (!mine) throw new ApiError(404, "not_found", "Token not found");
      db.accessTokens = db.accessTokens.filter((t) => t.id !== tokenId);
      return { value: undefined, events: [] };
    });
  }

  // ---- demo -------------------------------------------------------------

  async resetDemo() {
    this.persistence.clear();
    const seed = createSeed();
    this.persistence.write(seed);
    this.publish(seed, topics.demo, { type: "demo.reset" });
  }
}
