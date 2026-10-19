# 0012 — Build the UI first, as a backend-free demo

- Status: Accepted · 2026-10-18

## Decision

The first milestone is `apps/web` alone: a working demo of the full design (board, drag-and-drop, task panel, command palette, shortcuts, members/roles screen), with data from an in-memory mock persisted to `localStorage`, and realtime between tabs over `BroadcastChannel`.

The mock implements the same `ApiClient` interface the Rust API will serve, and the same `Realtime` interface (ADR 0003). Replacing it is: one HTTP `ApiClient`, one WebSocket `Realtime`. No screen changes.

## Feel requirements (non-negotiable)

Zero friction: the user never waits on the UI.

- Optimistic everything (ADR 0005); skeletons, never blocking spinners; no layout shift.
- Feedback on pointer-down; pressables scale to 0.97.
- Keyboard-triggered actions and the command palette do not animate.
- Custom ease-out curves, UI motion under 300 ms, exits faster than enters, only `transform`/`opacity`.
- Drag follows the pointer 1:1 from the grab point and settles without overshoot.
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.
- Undo toasts instead of confirmation dialogs.

## Why

An interactive demo settles design questions faster than static mockups, and forces the data contract to exist before the backend does.
