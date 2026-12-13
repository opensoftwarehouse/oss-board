# 0019 — Private data is encrypted on the server, not end to end

- Status: Proposed · implemented; field list pending Luan's ok · 2026-12-07
- Settles: open question 4

## Context

Open question 4 asked for data unreadable even by whoever runs the server. Only end-to-end encryption gives that. It would blind the MCP agents, which run server side and are the product's pitch (ADR 0016), and every member would need key exchange and key rotation. We prefer the agents.

## Decision

Everything is server side, in three layers:

1. **Always on:** TLS in transit and Neon's disk encryption.
2. **Secrets are hashed, never encrypted:** session tokens, PATs and invite tokens are stored as hashes. Nobody needs to read them back.
   - Amendment (2026-12-08): an invite keeps an encrypted copy of its token next to the hash, so an admin can copy a pending link again. Lookups still go through the hash, and the copy uses the same column encryption as private fields.
3. **Private fields are encrypted per column** by the Rust API before they reach Postgres:
   - AES-256-GCM from a vetted crate (RustCrypto `aes-gcm`), never hand-rolled.
   - Fresh random 96-bit nonce per value. NIST caps that at 2^32 encryptions per key; rotating the key (a new active id in `DATA_KEYS`) resets the count long before a team our size gets near it.
   - The ciphertext carries the key id, so the key can rotate.
   - The key comes from the environment (`DATA_KEYS`), never from the database or the repo.

Private fields (proposed):

| Data | Treatment |
| --- | --- |
| Task description, comments (when they exist) | encrypted column |
| User email | not shown in the product. If Better Auth must keep it, check whether its columns can be encrypted; if not, the Rust tables never copy it. |
| GitHub OAuth tokens | not needed after sign-in: do not keep them, or encrypt them if Better Auth has to |
| Session IP and user agent | do not keep them unless something needs them |
| Task title, labels, status, rank | plain: short, needed to sort and filter, shown in every list |

Rule for new fields: personal data or free text a user writes gets encrypted; anything the database sorts, filters or joins on stays plain.

## Consequences

- The operator (us) can still read private data through the running API. This protects against leaked dumps, backups and stolen disks, not against the server itself. We accept that knowingly.
- Realtime is untouched: the API encrypts on the way into the database, and events are built from the plaintext it already holds. Only encrypted fields pay a decrypt on read, measured in microseconds.
- MCP agents and the board keep working on every field.
- Postgres cannot search inside encrypted columns. Search over descriptions, if we add it, happens in the API or the client.
- Losing `DATA_KEYS` means losing the encrypted fields: keep it in the host's secret store with a backup.
- Better Auth's options for its own columns must be checked against the installed version before relying on them.

## Alternatives

| Option | Why not |
| --- | --- |
| **E2EE on private fields** | Meets "not even us", but MCP agents and server search go blind on those fields, and members need key exchange and rotation. |
| **E2EE on everything** | Same costs on every field. Agents would see nothing. |
| **Disk encryption only** | A leaked dump or backup is readable. |
| **Postgres `pgcrypto`** | The key would travel with every query and can end up in the database's logs. Encrypting in the API keeps the key out of Postgres. |

## Amendment · 2026-12-09: what Better Auth keeps

Decided by Diório: keep nothing nobody uses. `apps/web/src/lib/auth-privacy.ts` clears GitHub's access, refresh and id tokens on every account write, and the IP address and user agent on every session write, through Better Auth's `databaseHooks`. `updateAccountOnSignIn` is off. IP tracking itself stays on, because Better Auth's rate limiter reads the IP in memory. Migration `0002_scrub_auth_secrets.sql` clears what earlier sign-ins stored. The email stays in Better Auth's `user` table, which requires it; the Rust tables never copy it.

