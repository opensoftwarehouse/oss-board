# 0024 — Task images live in Postgres, encrypted, up to 5 MB

- Status: Accepted · 2026-12-09
- Builds on: ADR 0019 (server-side encryption), ADR 0005 (frontend data)

## Context

People paste screenshots when they report a bug. The board had nowhere to put them, so prints went to chat and got lost. The owner expects them to be screenshots, not videos or design files.

## Decision

- **Images only:** PNG, JPEG, WebP and GIF, up to 5 MB each. The API reads the type from the first bytes and ignores the client's `Content-Type`, so an SVG or HTML file cannot pass as an image and run script when opened.
- **Stored in Postgres** in an `attachments` table, one row per image, the bytes in a `bytea` column sealed with the same AES-256-GCM keyring as descriptions (ADR 0019). The AAD is the attachment id. Name, type and size stay plain.
- **Routes:** `POST /tasks/{id}/attachments?name=…` with the raw image as the body (members and up), `GET /attachments/{id}` (any member) and `DELETE /attachments/{id}` (members and up). `GET /tasks/{id}` lists them. The download answers `Cache-Control: private, immutable` and `nosniff`.
- **The web app** fetches an image with the same bearer token as every call and shows it through a blob URL, since `<img>` cannot send that header. In the new task dialog, images stay in the browser until the task exists, then upload; a failed upload says so in a toast and the task panel offers it again. Amended 2026-12-11: the dialog is gone (ADR 0025); images are added in the panel once the task exists.
- **A small realtime event.** An upload or a removal publishes `task.attachments` (task and project ids, no list) on the board's topic after the write; a tab showing that task fetches it again, like a changed description. Amended 2026-12-09: the first version sent nothing, and a teammate with the task open kept a removed image that then failed to load.
- **The cap holds under parallel uploads.** The count and the insert run in one transaction that locks the task row, so a paste of several images cannot pass 20. The body is read only after the role check, so a viewer cannot make the API take in 5 MB first. The web app checks the cap too and names the images left out.
- **The demo** keeps images in memory only. A reload drops them.

## Alternatives

- **Object storage (S3, R2).** Cheaper per GB and the usual answer, but one more service, credentials and signed URLs for a team of two. Revisit if the table passes a few GB.
- **Files on the API's disk.** Ties the API to one machine and its backups, which the hosting choice (open question 1) has not settled.
- **Base64 inside the description.** No new table, but a description would grow to megabytes and every task open would pay for it.

## Consequences

- Postgres grows with images. Neon's free tier has 0.5 GB, so roughly a hundred large screenshots. Watch it; moving to object storage later only changes the three routes.
- A task deleted and restored keeps its images; a task deleted for good removes them (`ON DELETE CASCADE`).
