//! Images on a task (ADR 0024). The bytes are sealed with the data keyring
//! like descriptions; the type comes from the bytes, never from the client,
//! so a file cannot pass as an image it is not.

use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, Path, Query, State},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::tasks::locate;
use crate::{
    AppState,
    access::{Role, any_member, id, require},
    auth::CurrentUser,
    error::ApiError,
};

/// Screenshots fit easily; anything bigger is better linked than stored.
pub const MAX_BYTES: usize = 5 * 1024 * 1024;
/// A bug report rarely needs more; the cap keeps one task, or a leaked token,
/// from filling the database (ADR 0024).
const MAX_PER_TASK: i64 = 20;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/tasks/{id}/attachments",
            // axum's default 2 MB cap would refuse a large screenshot first
            post(upload).layer(DefaultBodyLimit::max(MAX_BYTES + 1024)),
        )
        .route("/attachments/{id}", get(download).delete(remove))
}

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    id: Uuid,
    task_id: Uuid,
    name: String,
    content_type: String,
    size: i32,
    created_at: DateTime<Utc>,
}

const COLUMNS: &str = "id, task_id, name, content_type, size, created_at";

/// A task's attachments, oldest first, for GET /tasks/{id}.
pub async fn list(db: &sqlx::PgPool, task: Uuid) -> Result<Vec<Attachment>, ApiError> {
    let rows = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "SELECT {COLUMNS} FROM attachments WHERE task_id = $1 ORDER BY created_at, id"
    )))
    .bind(task)
    .fetch_all(db)
    .await?;
    Ok(rows)
}

/// The image type the bytes start with; anything else is refused.
fn sniff(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some("image/png"),
        [0xFF, 0xD8, 0xFF, ..] => Some("image/jpeg"),
        [b'G', b'I', b'F', b'8', ..] => Some("image/gif"),
        [
            b'R',
            b'I',
            b'F',
            b'F',
            _,
            _,
            _,
            _,
            b'W',
            b'E',
            b'B',
            b'P',
            ..,
        ] => Some("image/webp"),
        _ => None,
    }
}

fn aad(attachment: Uuid) -> Vec<u8> {
    format!("attachments.data:{attachment}").into_bytes()
}

#[derive(Deserialize)]
struct UploadQuery {
    name: Option<String>,
}

/// The file name as people see it: one line, at most 120 characters.
fn clean_name(name: Option<&str>) -> String {
    let name: String = name
        .unwrap_or_default()
        .chars()
        .filter(|c| !c.is_control())
        .take(120)
        .collect();
    let name = name.trim();
    if name.is_empty() {
        "image".into()
    } else {
        name.into()
    }
}

/// POST /tasks/{id}/attachments?name=…, the raw image as the body.
async fn upload(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(task): Path<String>,
    Query(q): Query<UploadQuery>,
    body: Bytes,
) -> Result<Json<Attachment>, ApiError> {
    let task = id(&task)?;
    let (ws, _, deleted) = locate(&s.db, task).await?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    if deleted {
        return Err(ApiError::not_found("Task not found"));
    }
    let (stored,): (i64,) = sqlx::query_as("SELECT count(*) FROM attachments WHERE task_id = $1")
        .bind(task)
        .fetch_one(&s.db)
        .await?;
    if stored >= MAX_PER_TASK {
        return Err(ApiError::conflict(
            "too_many",
            "A task holds up to 20 images; remove one first",
        ));
    }
    if body.len() > MAX_BYTES {
        return Err(ApiError::too_large("Images can be up to 5 MB"));
    }
    let content_type =
        sniff(&body).ok_or_else(|| ApiError::invalid("Only PNG, JPEG, WebP and GIF images"))?;
    // the id is the AAD, so it is chosen before sealing
    let attachment = Uuid::new_v4();
    let sealed = s.keys.encrypt(&body, &aad(attachment));
    let row: Attachment = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "INSERT INTO attachments (id, task_id, name, content_type, size, data, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING {COLUMNS}"
    )))
    .bind(attachment)
    .bind(task)
    .bind(clean_name(q.name.as_deref()))
    .bind(content_type)
    .bind(body.len() as i32)
    .bind(sealed)
    .bind(&user.id)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(row))
}

/// The task and workspace an attachment lives in, if its task is live.
async fn owner(s: &AppState, attachment: Uuid) -> Result<(Uuid, Uuid), ApiError> {
    let row: Option<(Uuid, Uuid)> = sqlx::query_as(
        "SELECT a.task_id, p.workspace_id FROM attachments a
         JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
         JOIN projects p ON p.id = t.project_id WHERE a.id = $1",
    )
    .bind(attachment)
    .fetch_optional(&s.db)
    .await?;
    row.ok_or_else(|| ApiError::not_found("Attachment not found"))
}

/// GET /attachments/{id}: the image itself, for members only.
async fn download(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(attachment): Path<String>,
) -> Result<Response, ApiError> {
    let attachment = id(&attachment)?;
    let (_, ws) = owner(&s, attachment).await?;
    require(&s.db, ws, &user.id, any_member).await?;
    let (content_type, sealed): (String, Vec<u8>) =
        sqlx::query_as("SELECT content_type, data FROM attachments WHERE id = $1")
            .bind(attachment)
            .fetch_one(&s.db)
            .await?;
    let bytes = s.keys.decrypt(&sealed, &aad(attachment)).map_err(|e| {
        tracing::error!(%attachment, error = %e, "cannot decrypt an attachment");
        ApiError::Db(sqlx::Error::Protocol("undecryptable attachment".into()))
    })?;
    let content_type = HeaderValue::from_str(&content_type)
        .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream"));
    Ok((
        [
            (header::CONTENT_TYPE, content_type),
            // an id never changes its bytes; private keeps shared caches out
            (
                header::CACHE_CONTROL,
                HeaderValue::from_static("private, max-age=31536000, immutable"),
            ),
            (
                header::X_CONTENT_TYPE_OPTIONS,
                HeaderValue::from_static("nosniff"),
            ),
        ],
        bytes,
    )
        .into_response())
}

async fn remove(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(attachment): Path<String>,
) -> Result<StatusCode, ApiError> {
    let attachment = id(&attachment)?;
    let (_, ws) = owner(&s, attachment).await?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    sqlx::query("DELETE FROM attachments WHERE id = $1")
        .bind(attachment)
        .execute(&s.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_type_comes_from_the_bytes() {
        assert_eq!(sniff(b"\x89PNG\r\n\x1a\n"), Some("image/png"));
        assert_eq!(sniff(b"\xFF\xD8\xFF\xE0"), Some("image/jpeg"));
        assert_eq!(sniff(b"GIF89a"), Some("image/gif"));
        assert_eq!(sniff(b"RIFF\0\0\0\0WEBPVP8 "), Some("image/webp"));
        assert_eq!(sniff(b"<svg xmlns="), None);
        assert_eq!(sniff(b""), None);
    }

    #[test]
    fn names_are_one_short_line() {
        assert_eq!(clean_name(Some("  print\n.png ")), "print.png");
        assert_eq!(clean_name(None), "image");
        assert_eq!(clean_name(Some(&"a".repeat(300))).len(), 120);
    }
}
