//! Images on a task (ADR 0024). The bytes are sealed with the data keyring
//! like descriptions; the type comes from the bytes, never from the client,
//! so a file cannot pass as an image it is not.

use axum::{
    Json, Router,
    body::Body,
    extract::{Path, Query, State},
    http::{HeaderValue, StatusCode, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use chrono::{DateTime, Utc};
use http_body_util::{BodyExt, LengthLimitError, Limited};
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

use super::tasks::locate;
use crate::{
    AppState,
    access::{CALLER_ROLE, Role, any_member, id, permit},
    auth::CurrentUser,
    error::ApiError,
    realtime::{self, Origin, project_topic},
};

/// Screenshots fit easily; anything bigger is better linked than stored.
pub const MAX_BYTES: usize = 5 * 1024 * 1024;
/// A bug report rarely needs more; the cap keeps one task, or a leaked token,
/// from filling the database (ADR 0024).
const MAX_PER_TASK: i64 = 20;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/tasks/{id}/attachments", post(upload))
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

/// Tells the task's viewers its images changed; they fetch the list again.
fn announce(s: &AppState, project: Uuid, task: Uuid, user: &CurrentUser, origin: Origin) {
    let body = json!({ "type": "task.attachments", "taskId": task, "projectId": project });
    realtime::announce(s, &project_topic(project), user, origin, body);
}

/// The body up to `MAX_BYTES`. Read only after the role check, so someone
/// who may not upload cannot make the server take in 5 MB first.
async fn read_image(body: Body) -> Result<Vec<u8>, ApiError> {
    match Limited::new(body, MAX_BYTES).collect().await {
        Ok(collected) => Ok(collected.to_bytes().to_vec()),
        Err(e) if e.is::<LengthLimitError>() => {
            Err(ApiError::too_large("Images can be up to 5 MB"))
        }
        Err(_) => Err(ApiError::invalid("The upload broke off")),
    }
}

/// POST /tasks/{id}/attachments?name=…, the raw image as the body.
async fn upload(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(task): Path<String>,
    Query(q): Query<UploadQuery>,
    body: Body,
) -> Result<Json<Attachment>, ApiError> {
    let task = id(&task)?;
    let at = locate(&s.db, task, &user.id).await?;
    permit(at.role, Role::edit_tasks)?;
    if at.deleted {
        return Err(ApiError::not_found("Task not found"));
    }
    let project = at.project;
    let body = read_image(body).await?;
    let content_type =
        sniff(&body).ok_or_else(|| ApiError::invalid("Only PNG, JPEG, WebP and GIF images"))?;
    // the id is the AAD, so it is chosen before sealing
    let attachment = Uuid::new_v4();
    let sealed = s.keys.encrypt(&body, &aad(attachment));
    // the task row lock makes parallel uploads count one after another, so
    // the cap holds; it also refuses a task deleted since the check above
    let mut tx = s.db.begin().await?;
    let live: Option<(Uuid,)> =
        sqlx::query_as("SELECT id FROM tasks WHERE id = $1 AND deleted_at IS NULL FOR UPDATE")
            .bind(task)
            .fetch_optional(&mut *tx)
            .await?;
    if live.is_none() {
        return Err(ApiError::not_found("Task not found"));
    }
    let (stored,): (i64,) = sqlx::query_as("SELECT count(*) FROM attachments WHERE task_id = $1")
        .bind(task)
        .fetch_one(&mut *tx)
        .await?;
    if stored >= MAX_PER_TASK {
        return Err(ApiError::conflict(
            "too_many",
            "A task holds up to 20 images; remove one first",
        ));
    }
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
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;
    announce(&s, project, task, &user, origin);
    Ok(Json(row))
}

/// The task and project an attachment lives in, if its task is live, and the
/// caller's role there (`CALLER_ROLE`).
async fn owner(
    s: &AppState,
    attachment: Uuid,
    user: &str,
) -> Result<(Uuid, Uuid, Option<Role>), ApiError> {
    let row: Option<(Uuid, Uuid, Option<String>)> = sqlx::query_as(sqlx::AssertSqlSafe(format!(
        "SELECT a.task_id, t.project_id, {CALLER_ROLE} FROM attachments a
         JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
         JOIN projects p ON p.id = t.project_id WHERE a.id = $1"
    )))
    .bind(attachment)
    .bind(user)
    .fetch_optional(&s.db)
    .await?;
    let (task, project, role) = row.ok_or_else(|| ApiError::not_found("Attachment not found"))?;
    Ok((task, project, role.as_deref().and_then(Role::parse)))
}

/// GET /attachments/{id}: the image itself, for members only.
async fn download(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(attachment): Path<String>,
) -> Result<Response, ApiError> {
    let attachment = id(&attachment)?;
    // one round trip: the role check and the image together. The bytes are
    // only read for a member, so others cannot make the server load 5 MB.
    let row: Option<(Option<String>, String, Option<Vec<u8>>)> =
        sqlx::query_as(sqlx::AssertSqlSafe(format!(
            "SELECT r.role, a.content_type, CASE WHEN r.role IS NOT NULL THEN a.data END
             FROM attachments a
             JOIN tasks t ON t.id = a.task_id AND t.deleted_at IS NULL
             JOIN projects p ON p.id = t.project_id
             CROSS JOIN LATERAL (SELECT {CALLER_ROLE} AS role) r
             WHERE a.id = $1"
        )))
        .bind(attachment)
        .bind(&user.id)
        .fetch_optional(&s.db)
        .await?;
    let (role, content_type, sealed) =
        row.ok_or_else(|| ApiError::not_found("Attachment not found"))?;
    permit(role.as_deref().and_then(Role::parse), any_member)?;
    let sealed = sealed.ok_or_else(|| ApiError::not_found("Attachment not found"))?;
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
    origin: Origin,
    Path(attachment): Path<String>,
) -> Result<StatusCode, ApiError> {
    let attachment = id(&attachment)?;
    let (task, project, role) = owner(&s, attachment, &user.id).await?;
    permit(role, Role::edit_tasks)?;
    sqlx::query("DELETE FROM attachments WHERE id = $1")
        .bind(attachment)
        .execute(&s.db)
        .await?;
    announce(&s, project, task, &user, origin);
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
