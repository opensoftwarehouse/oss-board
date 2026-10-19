# echo + board

[echo](https://github.com/luannzin/echo) is a local-first note taker: notes never leave your machine, and it lifts tasks and dates out of plain sentences. The board is shared and lives on a server. They connect through an AI assistant that talks to both over MCP, so neither app needs code for the other.

```
echo desktop ── MCP (loopback, local only) ──┐
                                             ├── your assistant (Claude Code / Claude Desktop / Cursor)
board API ───── MCP (HTTPS, Bearer PAT) ─────┘
```

Nothing from echo goes to the board unless you ask the assistant to move it.

## Status

The board's MCP server does not exist yet (ADR 0007, lands with the Rust API). This page is the recipe for when it does.

## Steps

1. **echo:** open the desktop build and turn on its MCP server (off by default; it runs only while echo is open). Note the loopback URL it shows.
2. **board:** Settings → Access tokens → create a token with `write` scope. Copy it once.
3. **assistant:** add both servers. For Claude Code:

```bash
claude mcp add --transport http echo http://127.0.0.1:<echo-port>/mcp
```

```bash
claude mcp add --transport http board https://<board-domain>/mcp --header "Authorization: Bearer <token>"
```

4. Ask, for example: *"Take this week's tasks from echo and add them to the OSS backlog, priority medium, assigned to me."*

## Later

A "send to board" action inside echo using the same token (Luan's call, lives in the echo repo). See [open-questions.md](../open-questions.md#5-deeper-echo-integration-luan-decides).
