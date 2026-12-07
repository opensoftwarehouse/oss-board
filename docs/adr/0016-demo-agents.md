# 0016 — Simulated MCP agents on the board (demo only)

- Status: Accepted · 2026-12-07
- Related: ADR 0007 (MCP server inside the API), open question 3 (live cursors)

## Context

The owner wants the product's pitch to be visible: AI agents connected over MCP, working the same board as people, with their cursors moving in real time. The real version needs the Rust API and its MCP server (ADR 0007), plus a decision on presence and cursors (open question 3, Luan decides). Neither exists in the backend-free demo (ADR 0012).

## Decision

The board gets an **Agents** toggle (members and up). It is off by default and saved per browser. When on, two sample agents ("Claude" and "Codex", both tagged "MCP") work the open project:

- `lib/agents/plan.ts` picks the next action as a pure function: advance a task one column, add a missing label, or raise its priority. It never touches done, pending or busy tasks: busy means open in the panel, mid-drag, or claimed by the other agent. Since it only moves tasks forward, a demo left running drifts toward Done.
- `components/board/agents.tsx` animates a cursor per agent. The cursor glides to the card, says what it is doing, and then makes the change through the same `useMoveTask` and `useUpdateTask` mutations a click uses. Changes are optimistic, persisted and broadcast to other tabs like any other. Cursors move by writing `translate` directly, without re-renders. The agents wait while a person drags, and under reduced motion the cursors jump instead of gliding.

This decides nothing about open question 3. The cursors are local to the tab and are not presence: other tabs see the agents' changes but not their cursors.

## Alternatives

- **Wait for the backend.** The idea would stay invisible for months.
- **Scripted video.** It can't be interacted with, and it would go stale as the UI changes.

## Consequences

- When the MCP server lands, the agent identities and actions come from real tool calls over realtime presence, and this layer is deleted. The planner and cursor component are only there to show the idea.
- Leaving agents on mutates the demo data. "Reset demo data" in the command palette restores it.
