# 0006 — Card order by fractional index

- Status: Accepted · 2026-10-18

## Decision

Each task has a `rank` string. Order inside a column = sort by `rank`. Moving a card computes a new rank between its new neighbours (`fractional-indexing` package; same algorithm in Rust later), so **one move writes one row**.

## Why

- Integer positions force renumbering every card below the drop point: many writes and many realtime events per move, and conflicts when two people move at once.
- With fractional ranks, two concurrent moves touch different rows and both survive.

## Alternatives

- **Integer position + renumber**: simple, but O(n) writes per move. Rejected.
- **Linked list (prev/next ids)**: one write per move, but reading order needs a walk and concurrent edits can break the chain.
- **Float positions**: precision runs out after many moves between the same two cards; strings do not.
