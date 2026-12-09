# 0022 — Agents name themselves, and their writes draw a cursor on the board

- Status: Accepted · 2026-12-09 (decided by Diório, who leads the project)
- Builds on: ADR 0003 (realtime), ADR 0007 (access tokens), ADR 0016 (demo agents), open question 3

## Context

Agents work the board through the API with a personal access token, and the MCP server will do the same (ADR 0007). People should see them work, as the demo agents show (ADR 0016). An agent has no mouse, and one person may run several agents (Claude, Codex, a script) with one account.

## Decision

- A write made with an access token puts an `agent` on its realtime event: `{ "name", "color" }`. A write from a signed-in person never does, whatever headers it sends.
- The agent names itself with optional headers on each write: `X-Agent-Name` (1–32 visible ASCII characters and spaces, trimmed; anything else, accents and emoji included, falls back, which also keeps out bidi overrides and zero-width characters) and `X-Agent-Color` (one of the label hues: gray, red, orange, yellow, green, teal, blue, violet, pink). A missing or unusable value falls back to `Agent` and `violet`. The MCP server will fill them from the client's own `clientInfo`.
- The token's name is not used. An agent knows best what it is, and one token may serve several agents.
- The board draws a cursor per agent (`components/board/live-agents.tsx`). The cursor glides to the card the write touched and says what it did, then fades after 6 s without writes. The label always shows the token owner's handle, which the server puts in the event, next to the self-declared name ("Claude · @di0rio"), so a name like another member's cannot pass for that person. At most 8 cursors show; one leaves the DOM once it has faded.
- Colours are named hues, not free values: each theme renders them legibly.

## Consequences

- Cursors appear only on writes. An agent that reads or thinks is invisible; a later MCP tool (`focus_task`) can show that through presence (open question 3).
- The name is not verified. That is acceptable because the owner is always shown, and the owner answers for their token.
- In the demo, the simulated agents (ADR 0016) stay as they are; in API mode they are off and this layer is on.
