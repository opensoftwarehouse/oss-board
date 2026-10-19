# 0007 — Personal access tokens and an MCP server inside the API

- Status: Accepted · 2026-10-18

## Decision

**Connecting anything** (bots, scripts, the Grok bot, AI assistants) goes through one mechanism: **personal access tokens (PATs)**.

- Created in Settings → Access tokens, shown once, stored hashed.
- Scope `read` or `write`, optional expiry, revocable, last-used timestamp.
- Act as their user, with that user's roles. Writes record "via token <name>" so bot actions are visible.
- A bot gets its own GitHub account (or a dedicated user) and its own token.

**MCP server** lives inside the Rust API with the official `rmcp` crate, Streamable HTTP transport at `/mcp`.

v0 tools: `list_projects`, `list_tasks`, `get_task`, `create_task`, `update_task`, `move_task`, `assign_task`. Each tool is a thin wrapper over the same service code the REST API uses, so behaviour and permissions are identical.

## How clients connect (market standard, Oct 2026)

| Client | Auth it accepts | Our support |
| --- | --- | --- |
| Claude Code, Cursor, scripts, bots | `Authorization: Bearer <token>` header in config | **v0**, with PATs |
| claude.ai / Claude Desktop custom connectors | OAuth only (or no auth) | **v1** |

The MCP spec (revision 2026-07-28) expects remote servers to be OAuth 2.1 resource servers: publish Protected Resource Metadata (RFC 9728), accept clients identified by a Client ID Metadata Document (CIMD), with Dynamic Client Registration kept for older clients, and reject tokens issued for another server (audience binding). In v1 we add an OAuth 2.1 authorization server (own Rust implementation or a self-hosted IdP, see open question 2) and keep PATs for headless use.

## Alternatives

| Option | Why not |
| --- | --- |
| Separate MCP service (Node) | Duplicates permissions and data access; another deploy. |
| Generate MCP tools from OpenAPI | Tools end up shaped like endpoints, not like tasks people ask for. |
| OAuth from day one | Required for claude.ai connectors, but a lot of work before anything else exists. PATs unblock bots and Claude Code now. |

Sources: [sources.md](../sources.md#mcp-and-connecting-clients-adr-0007).
