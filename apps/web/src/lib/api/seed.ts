import { seedRanks } from "@/lib/rank";
import type {
  AccessToken,
  Invite,
  Label,
  Membership,
  Priority,
  Project,
  Status,
  TaskDetail,
  User,
  Workspace,
} from "./types";

/**
 * A task row. Deleting sets `deletedAt` instead of removing it, so undo can
 * restore it by id without trusting anything the client sends back.
 */
export type StoredTask = Omit<TaskDetail, "attachments"> & {
  deletedAt?: string;
};

/** Everything the mock API stores. The Rust API keeps the same shapes in Postgres. */
export type DbState = {
  /** bumped when the shape changes; an older saved demo is reseeded */
  version: 3;
  meId: string;
  users: User[];
  workspaces: Workspace[];
  memberships: Membership[];
  projects: Project[];
  /** Deleting sets `deletedAt`, as for tasks, so Undo keeps the task links */
  labels: (Label & { deletedAt?: string })[];
  tasks: StoredTask[];
  invites: Invite[];
  /** Tokens with their owner; the mock keeps no secret, the API keeps a hash */
  accessTokens: (AccessToken & { userId: string })[];
  /** Last issued task number per project id */
  counters: Record<string, number>;
};

// Fixed so the seed is deterministic (no Date.now at module scope).
const BASE = Date.parse("2026-10-01T09:00:00.000Z");
const at = (minutes: number) => new Date(BASE + minutes * 60_000).toISOString();

const users: User[] = [
  {
    id: "u_diorio",
    name: "Diório",
    handle: "di0rio",
    avatarUrl: null,
  },
  { id: "u_luan", name: "Luan", handle: "luan", avatarUrl: null },
  {
    id: "u_marina",
    name: "Marina Costa",
    handle: "marinacosta",
    avatarUrl: null,
  },
  {
    id: "u_caio",
    name: "Caio Mendes",
    handle: "caiom",
    avatarUrl: null,
  },
];

const workspaces: Workspace[] = [
  { id: "w_oss", slug: "oss-house", name: "OSS House", createdAt: at(0) },
  { id: "w_me", slug: "personal", name: "Personal", createdAt: at(10) },
];

const memberships: Membership[] = [
  {
    id: "m_1",
    workspaceId: "w_oss",
    userId: "u_diorio",
    role: "owner",
    joinedAt: at(0),
  },
  {
    id: "m_2",
    workspaceId: "w_oss",
    userId: "u_luan",
    role: "admin",
    joinedAt: at(5),
  },
  {
    id: "m_3",
    workspaceId: "w_oss",
    userId: "u_marina",
    role: "member",
    joinedAt: at(60),
  },
  {
    id: "m_4",
    workspaceId: "w_oss",
    userId: "u_caio",
    role: "viewer",
    joinedAt: at(120),
  },
  {
    id: "m_5",
    workspaceId: "w_me",
    userId: "u_diorio",
    role: "owner",
    joinedAt: at(10),
  },
];

const projects: Project[] = [
  { id: "p_oss", workspaceId: "w_oss", key: "OSS", slug: "oss", name: "OSS" },
  { id: "p_echo", workspaceId: "w_oss", key: "ECH", slug: "ech", name: "Echo" },
  { id: "p_site", workspaceId: "w_oss", key: "SIT", slug: "sit", name: "Site" },
  {
    id: "p_notes",
    workspaceId: "w_me",
    key: "NTS",
    slug: "nts",
    name: "Notes",
  },
];

const labelColors = {
  Bug: "red",
  Feature: "violet",
  Design: "pink",
  Docs: "teal",
  Infra: "orange",
  Chore: "gray",
} as const;
const labels: Label[] = [
  ...Object.entries(labelColors).map(([name, color]) => ({
    id: `l_${name.toLowerCase()}`,
    workspaceId: "w_oss",
    name,
    color,
  })),
  { id: "l_idea", workspaceId: "w_me", name: "Idea", color: "yellow" },
  { id: "l_errand", workspaceId: "w_me", name: "Errand", color: "green" },
];

type Row = [
  title: string,
  status: Status,
  priority: Priority,
  labels: string[],
  assignee: string | null,
  description?: string,
];

const d = "diorio";
const l = "luan";
const m = "marina";

const rows: Record<string, Row[]> = {
  p_oss: [
    [
      "Define the task schema for the Rust API",
      "done",
      "high",
      ["Feature", "Docs"],
      d,
      "Statuses, priorities, fractional rank. See `docs/` for the contract.",
    ],
    [
      "Kanban board: drag between columns",
      "in_progress",
      "urgent",
      ["Feature"],
      d,
      "Cards move **1:1** with the pointer. Only the moved card changes rank.",
    ],
    [
      "Keyboard shortcuts and the shortcuts sheet",
      "in_progress",
      "high",
      ["Feature"],
      l,
    ],
    [
      "Task side panel with inline editing",
      "review",
      "high",
      ["Feature", "Design"],
      m,
      "Edits save on blur. No save button.\n\n- title\n- description (markdown)\n- status, priority, assignee, labels",
    ],
    [
      "Realtime sync between tabs",
      "review",
      "medium",
      ["Feature", "Infra"],
      l,
      "BroadcastChannel now, WebSocket later. Same contract test.",
    ],
    ["Command palette: open a task by id", "todo", "medium", ["Feature"], m],
    ["Members page: roles and invites", "todo", "medium", ["Feature"], d],
    ["CI: lint, typecheck, test, build, e2e", "todo", "high", ["Infra"], l],
    ["Undo toast for deletes", "backlog", "low", ["Feature"], null],
    ["Label management screen", "backlog", "low", ["Feature", "Design"], null],
    [
      "Swap the mock for the Rust API client",
      "backlog",
      "none",
      ["Infra"],
      null,
      "Implement `ApiClient` against Axum. The mock stays for the demo.",
    ],
    ["Tauri desktop shell", "backlog", "none", ["Infra"], null],
  ],
  p_echo: [
    ["Capture audio from the default input", "done", "high", ["Feature"], l],
    [
      "Waveform preview while recording",
      "in_progress",
      "medium",
      ["Feature", "Design"],
      m,
    ],
    [
      "Fix clipping on loud inputs",
      "in_progress",
      "urgent",
      ["Bug"],
      l,
      "Peaks above -1 dBFS clip the preview. Normalise before drawing.",
    ],
    ["Export to WAV and FLAC", "todo", "medium", ["Feature"], null],
    ["Settings: choose the input device", "todo", "low", ["Feature"], m],
    ["Crash when the device is unplugged", "review", "high", ["Bug"], d],
    ["Docs: getting started", "backlog", "low", ["Docs"], null],
    ["Noise gate", "backlog", "none", ["Feature"], null],
    ["Release checklist", "backlog", "low", ["Chore"], null],
  ],
  p_site: [
    ["Hero: particle mark on mobile", "done", "medium", ["Design"], d],
    ["Portuguese copy review", "review", "medium", ["Docs"], m],
    [
      "Contact form with spam protection",
      "in_progress",
      "high",
      ["Feature"],
      d,
    ],
    [
      "Fix header jump when the logo compacts",
      "todo",
      "medium",
      ["Bug", "Design"],
      l,
    ],
    ["Lighthouse pass", "todo", "low", ["Chore"], null],
    ["Add the brand page to the sitemap", "backlog", "low", ["Chore"], null],
    ["Case study template", "backlog", "none", ["Design", "Docs"], null],
  ],
  p_notes: [
    ["Plan the demo day", "todo", "high", ["Idea"], d],
    ["Renew the domain", "backlog", "medium", ["Errand"], d],
    ["Read the Axum extractors docs", "done", "low", ["Idea"], d],
  ],
};

export function createSeed(): DbState {
  const tasks: StoredTask[] = [];
  const counters: Record<string, number> = {};
  let minute = 30;

  for (const project of projects) {
    const list = rows[project.id] ?? [];
    // One rank sequence per status column, in row order.
    const perStatus = new Map<Status, number>();
    for (const row of list)
      perStatus.set(row[1], (perStatus.get(row[1]) ?? 0) + 1);
    const ranks = new Map<Status, string[]>();
    for (const [status, count] of perStatus)
      ranks.set(status, seedRanks(count));

    list.forEach(
      ([title, status, priority, labelNames, assignee, description], i) => {
        const number = i + 1;
        const created = at(minute);
        minute += 17;
        tasks.push({
          id: `t_${project.slug}_${number}`,
          projectId: project.id,
          number,
          identifier: `${project.key}-${number}`,
          title,
          description: description ?? "",
          status,
          priority,
          labelIds: labelNames.map((n) => `l_${n.toLowerCase()}`),
          assigneeId: assignee ? `u_${assignee}` : null,
          rank: (ranks.get(status) as string[]).shift() as string,
          version: 1,
          createdAt: created,
          updatedAt: created,
        });
      },
    );
    counters[project.id] = list.length;
  }

  return {
    version: 3,
    meId: "u_diorio",
    users,
    workspaces,
    memberships,
    projects,
    labels,
    tasks,
    invites: [],
    accessTokens: [],
    counters,
  };
}
