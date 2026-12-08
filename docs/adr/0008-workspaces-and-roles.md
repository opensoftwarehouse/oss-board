# 0008 — Workspaces, roles and invites

- Status: Accepted · 2026-10-18

## Decision

```
User ──< Membership(role) >── Workspace ──< Project ──< Task
                                   └──< Invite
```

- Anyone can log in with GitHub. Logging in alone shows nothing: you create a workspace or accept an invite.
- Creating a workspace makes you its `owner`.
- A user can belong to many workspaces and switch between them (Linear-style switcher).
- Roles per workspace:

| Role | Can |
| --- | --- |
| `owner` | everything, delete workspace, transfer ownership. At least one per workspace. |
| `admin` | manage members, roles (up to admin), invites, projects |
| `member` | create, edit, move, assign, delete tasks |
| `viewer` | read only |

- **Invites:** a link (pick the role) or a GitHub @handle. Optional auto-join for members of a given GitHub org.
  - A link expires after 1 day, 7 days (default), 30 days or never, and allows 1, 10, 30 or unlimited (default) joins. The client sends hours, not a date, so the server's clock sets `expiresAt`.
  - A link that reaches its limit is deleted; an expired one answers `410 expired` and drops out of the pending list. Opening a link you already joined through does not count as a use.
  - A GitHub invite is single-use and never expires; it is used up when that person opens it, even if they were already a member.
- **Instance guard (self-hosting):** `SIGNUP_ALLOWLIST` env (GitHub users/orgs) decides who may create workspaces on a server, so strangers cannot fill ours.
- Permissions are checked in one place in the API (a `require_role(workspace, min_role)` guard), never in the UI alone. The UI only hides what you cannot do.

## Why not "first login becomes owner"

That only works for one team per server and breaks the moment a second team exists. Workspaces cost little now and avoid a migration later.

## Later

Teams inside a workspace and per-project permissions, if a workspace grows large enough to need them.
