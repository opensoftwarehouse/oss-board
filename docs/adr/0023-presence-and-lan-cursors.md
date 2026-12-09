# 0023 — Presence over the socket, with an optional direct LAN link for pointers

- Status: Accepted · 2026-12-09 (decided by Diório, who leads the project)
- Builds on: ADR 0003 (realtime), ADR 0021 (socket auth), ADR 0022 (agent cursors), open question 3

## Context

People want to see each other's pointers on a board, each in a cursor they picked, and to have them move with no visible lag. Pointers are throwaway: a lost update is replaced by the next one, nothing is stored, nothing needs a permission check per move. Task data is the opposite: the API must check permissions and assign versions, so it always goes through the server.

## Decision

**Presence rides the realtime socket.** A tab subscribed to `project:<id>` may send `{"type":"presence","topic","state"}`; the API relays it to the topic's other tabs with a `from` it fills in itself (client id, user id, name, handle, avatar), so nobody can speak as someone else. Never stored. A separate broadcast channel per board (`presence:project:<id>`) keeps a burst of pointers from making data subscribers lag and refetch: a lagging presence forwarder just skips. At most 40 presence or signal messages a second per socket; extras are dropped. When a socket leaves a board, or closes for any reason, the API tells the others (`state: null`).

**What a pointer says.** Its position relative to what is under it: a card (`{task}`) or a column (`{column}`) plus fractions of that box, else the board. Screens differ, so pixels would land in the wrong place; a card is the same card everywhere. Each tab eases its drawn cursors toward the latest position every frame, so ~30 updates a second look continuous. A tab alone on a board sends only a keepalive every 5 s; peers silent for 15 s are dropped.

**Skins.** A colour from the label hues, a shape (arrow, dot, ring) and a size (S, M, L): fixed sets that each theme draws legibly, and no uploads (hosting, moderation, SVG sanitising). Saved on the user (`PATCH /me/cursor`, `users.cursor`) so it follows them to any browser, and sent inside each pointer state. Receivers check every part against the sets before drawing.

**LAN mode, chosen per device.** In the account page a person picks "Server" or "Direct on LAN" for this device; whether a direct link can form depends on the network the device is on. In LAN mode the tab opens WebRTC data channels to the board's peers that also chose LAN, with **no STUN or TURN server**: only host candidates, so a link forms on a local network and nowhere else. The socket carries the signalling (`{"type":"signal","to","topic","data"}`, relayed only between tabs on the same board) and stays the fallback: pointers go straight to linked peers and through the server to everyone else. Channels are unordered with no retransmits, since a late pointer is worse than a lost one. A sequence number in each state lets a peer drop the copy that arrives second.

Only pointers go peer to peer. Tasks never do: with no server in the path, anyone could announce a change they have no right to make, and each browser could end up with a different board.

## Consequences

- Without the API running there is no board at all, LAN mode included: the socket introduces the peers and the data lives on the server. A team that wants no external server runs the whole stack on one machine of the network ("host on the LAN").
- Browsers hide local IP addresses behind mDNS names; on networks that block mDNS no direct link forms and pointers simply keep going through the server.
- Who is on a board is known only through presence, so a direct link can only form after the server has introduced both sides; a signal from a tab not seen on the board is ignored.
- Pointer latency over the socket was not measured before adding LAN mode, against the earlier advice in open question 3; the owner chose to have both and let each person pick.
