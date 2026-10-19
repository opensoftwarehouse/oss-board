# 0010 — Desktop app with Tauri

- Status: Planned · 2026-10-18

## Decision

`apps/desktop` wraps the web app in **Tauri** (Rust shell, system webview). Same UI, plus native niceties: global shortcut to create a task, tray, notifications, deep links (`oss://task/OSS-12`).

## Why

- Small binaries and low memory compared to Electron.
- Rust on both sides of the project; echo already ships with Tauri, so we can borrow Luan's setup (CI release builds, signing).

## Open

- Static export vs. pointing the webview at the hosted app (Next features like server components need a server; a hosted URL is simplest first).
- Auto-update channel and code signing.

## Alternatives

- **Electron**: heavier (bundles Chromium), but identical rendering on every OS.
- **PWA only**: no global shortcuts or tray.
