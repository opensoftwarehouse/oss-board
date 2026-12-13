# Glossary

| Term | Meaning here |
| --- | --- |
| **User** | A person, identified by their GitHub account. Logging in alone grants access to nothing. |
| **Workspace** | A team. Owns projects, members and invites. A user can belong to many and switch between them. |
| **Membership** | A user's seat in a workspace, with one role. |
| **Role** | `owner` (everything, incl. delete workspace and transfer ownership), `admin` (members, invites, projects), `member` (create and edit tasks), `viewer` (read only). |
| **Invite** | Expiring link or GitHub @handle that creates a membership when accepted. |
| **Project** | A board inside a workspace. Has a short uppercase **key** (`OSS`). |
| **Task** | A card. Shown as `KEY-number` (`OSS-12`), the number is per project and never reused. |
| **Status** | The column: `backlog`, `todo`, `in_progress`, `review`, `done`. |
| **Priority** | `none`, `urgent`, `high`, `medium`, `low`. |
| **Rank** | Fractional-index string that orders tasks inside a status (ADR 0006). |
| **Topic** | Realtime channel name, one per project (`project:<id>`). |
| **Event** | A realtime message published after a write (`task.created`, `task.updated`, `task.deleted`; a move is a `task.updated`). The full list is in `apps/web/src/lib/realtime/types.ts`.. |
| **PAT** | Personal access token. Lets scripts, bots and MCP clients act as a user (ADR 0007). |
| **Optimistic update** | UI shows the result before the server confirms, and rolls back on failure. |
| **echo** | Luan's local-first note taker that lifts tasks out of sentences ([integrations/echo.md](integrations/echo.md)). |
