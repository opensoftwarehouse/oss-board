//! Tasks: the board's cards. Lists return cards without the description;
//! GET /tasks/{id} returns it, decrypted (ADR 0019). Every write bumps
//! `version`, the number realtime clients compare (ADR 0003).

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value, json};
use sqlx::AssertSqlSafe;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::{
    AppState,
    access::{CALLER_ROLE, Role, any_member, id, permit, require},
    auth::CurrentUser,
    crypto::Keyring,
    error::ApiError,
    rank,
    realtime::{self, Origin, project_topic},
};

use super::{DESCRIPTION_MAX, TITLE_MAX, fits};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/projects/{id}/tasks", get(list).post(create))
        .route("/tasks/{id}", get(detail).patch(update).delete(remove))
        .route("/tasks/{id}/move", post(move_task))
        .route("/tasks/{id}/restore", post(restore))
        .route("/labels/{id}/tasks", get(label_tasks))
}

const STATUSES: [&str; 5] = ["backlog", "todo", "in_progress", "review", "done"];
const PRIORITIES: [&str; 5] = ["none", "urgent", "high", "medium", "low"];

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    id: Uuid,
    project_id: Uuid,
    number: i32,
    #[sqlx(rename = "key")]
    #[serde(skip)]
    project_key: String,
    #[sqlx(skip)]
    identifier: String,
    title: String,
    status: String,
    priority: String,
    label_ids: Vec<Uuid>,
    assignee_id: Option<String>,
    rank: String,
    version: i32,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct Detail {
    #[serde(flatten)]
    card: Card,
    description: String,
    attachments: Vec<super::attachments::Attachment>,
}

/// Card columns; the caller adds WHERE and keeps the GROUP BY.
const CARD: &str = "SELECT t.id, t.project_id, t.number, p.key, t.title, t.status, t.priority,
        coalesce(array_agg(tl.label_id ORDER BY tl.label_id) FILTER (WHERE tl.label_id IS NOT NULL), '{}') AS label_ids,
        t.assignee_id, t.rank, t.version, t.created_at, t.updated_at
    FROM tasks t JOIN projects p ON p.id = t.project_id
    LEFT JOIN (task_labels tl JOIN labels l ON l.id = tl.label_id AND l.deleted_at IS NULL)
        ON tl.task_id = t.id";

/// A card plus its sealed description, for the panel.
#[derive(sqlx::FromRow)]
struct WithDescription {
    #[sqlx(flatten)]
    card: Card,
    description: Option<Vec<u8>>,
}

fn finish(mut card: Card) -> Card {
    card.identifier = format!("{}-{}", card.project_key, card.number);
    card
}

async fn card(db: impl sqlx::PgExecutor<'_>, task: Uuid) -> Result<Card, ApiError> {
    let card: Option<Card> = sqlx::query_as(AssertSqlSafe(format!(
        "{CARD} WHERE t.id = $1 AND t.deleted_at IS NULL GROUP BY t.id, p.key"
    )))
    .bind(task)
    .fetch_optional(db)
    .await?;
    card.map(finish)
        .ok_or_else(|| ApiError::not_found("Task not found"))
}

/// Where a task lives, whether it is deleted, and the caller's role there.
pub(super) struct Located {
    pub ws: Uuid,
    pub project: Uuid,
    pub deleted: bool,
    pub role: Option<Role>,
}

/// One round trip for what every task route checks first. The caller's role
/// comes along (`CALLER_ROLE`); pass it to `permit`.
pub(super) async fn locate(db: &PgPool, task: Uuid, user: &str) -> Result<Located, ApiError> {
    let row: Option<(Uuid, Uuid, bool, Option<String>)> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT p.workspace_id, t.project_id, t.deleted_at IS NOT NULL, {CALLER_ROLE}
         FROM tasks t JOIN projects p ON p.id = t.project_id WHERE t.id = $1"
    )))
    .bind(task)
    .bind(user)
    .fetch_optional(db)
    .await?;
    let (ws, project, deleted, role) = row.ok_or_else(|| ApiError::not_found("Task not found"))?;
    Ok(Located {
        ws,
        project,
        deleted,
        role: role.as_deref().and_then(Role::parse),
    })
}

/// Tells the project's subscribers about a committed write (ADR 0003).
fn announce(s: &AppState, project: Uuid, user: &CurrentUser, origin: Origin, body: Value) {
    realtime::announce(s, &project_topic(project), user, origin, body);
}

fn created(card: &Card) -> Value {
    json!({ "type": "task.created", "version": card.version, "task": card })
}

/// A `task.updated` carrying only the fields the write changed, as the web
/// cache patches them (`TaskChanges` in apps/web/src/lib/api/types.ts).
fn updated(card: &Card, mut changes: Map<String, Value>, description_changed: bool) -> Value {
    changes.insert("updatedAt".into(), json!(card.updated_at));
    let mut body = json!({
        "type": "task.updated",
        "version": card.version,
        "taskId": card.id,
        "projectId": card.project_id,
        "changes": changes,
    });
    if description_changed {
        body["descriptionChanged"] = json!(true);
    }
    body
}

fn aad(task: Uuid) -> Vec<u8> {
    format!("tasks.description:{task}").into_bytes()
}

fn seal(keys: &Keyring, task: Uuid, text: &str) -> Option<Vec<u8>> {
    (!text.is_empty()).then(|| keys.encrypt(text.as_bytes(), &aad(task)))
}

async fn list(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(project): Path<String>,
) -> Result<Json<Vec<Card>>, ApiError> {
    let project = id(&project)?;
    let (_, role) = project_workspace(&s.db, project, &user.id).await?;
    permit(role, any_member)?;
    let rows: Vec<Card> = sqlx::query_as(AssertSqlSafe(format!(
        "{CARD} WHERE t.project_id = $1 AND t.deleted_at IS NULL
         GROUP BY t.id, p.key ORDER BY t.rank, t.id"
    )))
    .bind(project)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows.into_iter().map(finish).collect()))
}

/// The live tasks that carry a label, across the workspace's projects, most
/// recently changed first: the labels page shows where a label is used.
async fn label_tasks(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(label): Path<String>,
) -> Result<Json<Vec<Card>>, ApiError> {
    let label = id(&label)?;
    let ws: Option<(Uuid,)> =
        sqlx::query_as("SELECT workspace_id FROM labels WHERE id = $1 AND deleted_at IS NULL")
            .bind(label)
            .fetch_optional(&s.db)
            .await?;
    let (ws,) = ws.ok_or_else(|| ApiError::not_found("Label not found"))?;
    require(&s.db, ws, &user.id, any_member).await?;
    let rows: Vec<Card> = sqlx::query_as(AssertSqlSafe(format!(
        "{CARD} WHERE t.deleted_at IS NULL
           AND t.id IN (SELECT task_id FROM task_labels WHERE label_id = $1)
         GROUP BY t.id, p.key ORDER BY t.updated_at DESC, t.id"
    )))
    .bind(label)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows.into_iter().map(finish).collect()))
}

/// A project's workspace and the caller's role there, in one round trip.
async fn project_workspace(
    db: &PgPool,
    project: Uuid,
    user: &str,
) -> Result<(Uuid, Option<Role>), ApiError> {
    let row: Option<(Uuid, Option<String>)> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT p.workspace_id, {CALLER_ROLE} FROM projects p WHERE p.id = $1"
    )))
    .bind(project)
    .bind(user)
    .fetch_optional(db)
    .await?;
    let (ws, role) = row.ok_or_else(|| ApiError::not_found("Project not found"))?;
    Ok((ws, role.as_deref().and_then(Role::parse)))
}

async fn detail(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(task): Path<String>,
) -> Result<Json<Detail>, ApiError> {
    let task = id(&task)?;
    let at = locate(&s.db, task, &user.id).await?;
    permit(at.role, any_member)?;
    if at.deleted {
        return Err(ApiError::not_found("Task not found"));
    }
    // the card and its description in one read; t.id is the key, so the
    // description needs no GROUP BY of its own
    let row: Option<WithDescription> = sqlx::query_as(AssertSqlSafe(format!(
        "{} WHERE t.id = $1 AND t.deleted_at IS NULL GROUP BY t.id, p.key",
        CARD.replacen("SELECT ", "SELECT t.description, ", 1)
    )))
    .bind(task)
    .fetch_optional(&s.db)
    .await?;
    let WithDescription {
        card,
        description: blob,
    } = row.ok_or_else(|| ApiError::not_found("Task not found"))?;
    let card = finish(card);
    let description = match blob {
        None => String::new(),
        Some(b) => {
            let plain = s.keys.decrypt(&b, &aad(task)).map_err(|e| {
                tracing::error!(%task, error = %e, "cannot decrypt a description");
                ApiError::Db(sqlx::Error::Protocol("undecryptable description".into()))
            })?;
            String::from_utf8_lossy(&plain).into_owned()
        }
    };
    let attachments = super::attachments::list(&s.db, task).await?;
    Ok(Json(Detail {
        card,
        description,
        attachments,
    }))
}

/// Checks that every label belongs to the workspace and the assignee is a member.
async fn check_refs(
    tx: &mut Transaction<'_, Postgres>,
    ws: Uuid,
    labels: Option<&[Uuid]>,
    assignee: Option<&str>,
) -> Result<(), ApiError> {
    if let Some(labels) = labels.filter(|l| !l.is_empty()) {
        let (n,): (i64,) =
            sqlx::query_as("SELECT count(*) FROM labels WHERE workspace_id = $1 AND id = ANY($2) AND deleted_at IS NULL")
                .bind(ws)
                .bind(labels)
                .fetch_one(&mut **tx)
                .await?;
        if n as usize != labels.len() {
            return Err(ApiError::invalid("Unknown label"));
        }
    }
    if let Some(user) = assignee {
        let member: Option<(i32,)> =
            sqlx::query_as("SELECT 1 FROM memberships WHERE workspace_id = $1 AND user_id = $2")
                .bind(ws)
                .bind(user)
                .fetch_optional(&mut **tx)
                .await?;
        if member.is_none() {
            return Err(ApiError::invalid("The assignee is not a member"));
        }
    }
    Ok(())
}

async fn set_labels(
    tx: &mut Transaction<'_, Postgres>,
    task: Uuid,
    labels: &[Uuid],
) -> Result<(), ApiError> {
    // links to deleted labels stay: the client never sees them, and Undo on
    // the label must bring them back
    sqlx::query(
        "DELETE FROM task_labels WHERE task_id = $1
         AND label_id IN (SELECT id FROM labels WHERE deleted_at IS NULL)",
    )
    .bind(task)
    .execute(&mut **tx)
    .await?;
    sqlx::query(
        "INSERT INTO task_labels (task_id, label_id) SELECT $1, unnest($2::uuid[])
         ON CONFLICT DO NOTHING",
    )
    .bind(task)
    .bind(labels)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

fn check_status(status: &str) -> Result<(), ApiError> {
    STATUSES
        .contains(&status)
        .then_some(())
        .ok_or_else(|| ApiError::invalid("Unknown status"))
}

fn check_priority(priority: &str) -> Result<(), ApiError> {
    PRIORITIES
        .contains(&priority)
        .then_some(())
        .ok_or_else(|| ApiError::invalid("Unknown priority"))
}

fn check_rank(r: &str) -> Result<(), ApiError> {
    rank::key_between(Some(r), None)
        .map(|_| ())
        .map_err(|_| ApiError::invalid("Invalid rank"))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewTask {
    title: String,
    status: Option<String>,
    priority: Option<String>,
    description: Option<String>,
    label_ids: Option<Vec<Uuid>>,
    assignee_id: Option<String>,
    rank: Option<String>,
}

async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(project): Path<String>,
    Json(input): Json<NewTask>,
) -> Result<Json<Card>, ApiError> {
    let project = id(&project)?;
    let (ws, role) = project_workspace(&s.db, project, &user.id).await?;
    permit(role, Role::edit_tasks)?;
    let title = input.title.trim();
    if title.is_empty() {
        return Err(ApiError::invalid("Title is required"));
    }
    fits(title, TITLE_MAX, "Title")?;
    if let Some(d) = &input.description {
        fits(d, DESCRIPTION_MAX, "Description")?;
    }
    let status = input.status.as_deref().unwrap_or("backlog");
    let priority = input.priority.as_deref().unwrap_or("none");
    check_status(status)?;
    check_priority(priority)?;
    if let Some(r) = &input.rank {
        check_rank(r)?;
    }
    let labels = input.label_ids.unwrap_or_default();

    let mut tx = s.db.begin().await?;
    check_refs(&mut tx, ws, Some(&labels), input.assignee_id.as_deref()).await?;
    // the counter row lock also serialises concurrent creates in this project,
    // so two of them cannot both rank themselves after the same last card
    let (number,): (i32,) = sqlx::query_as(
        "UPDATE projects SET task_counter = task_counter + 1 WHERE id = $1 RETURNING task_counter",
    )
    .bind(project)
    .fetch_one(&mut *tx)
    .await?;
    let rank = match input.rank {
        Some(r) => r,
        None => {
            let (last,): (Option<String>,) = sqlx::query_as(
                "SELECT max(rank) FROM tasks WHERE project_id = $1 AND status = $2 AND deleted_at IS NULL",
            )
            .bind(project)
            .bind(status)
            .fetch_one(&mut *tx)
            .await?;
            rank::key_between(last.as_deref(), None)
                .map_err(|_| ApiError::conflict("rank", "No room left in this column"))?
        }
    };
    let task = Uuid::new_v4();
    let description = seal(&s.keys, task, input.description.as_deref().unwrap_or(""));
    sqlx::query(
        "INSERT INTO tasks (id, project_id, number, title, description, status, priority, assignee_id, rank)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
    )
    .bind(task)
    .bind(project)
    .bind(number)
    .bind(title)
    .bind(description)
    .bind(status)
    .bind(priority)
    .bind(&input.assignee_id)
    .bind(&rank)
    .execute(&mut *tx)
    .await?;
    set_labels(&mut tx, task, &labels).await?;
    let card = card(&mut *tx, task).await?;
    tx.commit().await?;
    announce(&s, project, &user, origin, created(&card));
    Ok(Json(card))
}

/// `null` and a missing field differ for nullable fields: null clears it.
fn nullable<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    d: D,
) -> Result<Option<Option<T>>, D::Error> {
    Option::deserialize(d).map(Some)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Patch {
    title: Option<String>,
    description: Option<String>,
    status: Option<String>,
    priority: Option<String>,
    label_ids: Option<Vec<Uuid>>,
    #[serde(default, deserialize_with = "nullable")]
    assignee_id: Option<Option<String>>,
}

async fn update(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(task): Path<String>,
    Json(patch): Json<Patch>,
) -> Result<Json<Card>, ApiError> {
    let task = id(&task)?;
    let Located {
        ws, deleted, role, ..
    } = locate(&s.db, task, &user.id).await?;
    permit(role, Role::edit_tasks)?;
    if deleted {
        return Err(ApiError::not_found("Task not found"));
    }
    let title = patch.title.as_deref().map(str::trim);
    if title == Some("") {
        return Err(ApiError::invalid("Title is required"));
    }
    if let Some(t) = title {
        fits(t, TITLE_MAX, "Title")?;
    }
    if let Some(d) = &patch.description {
        fits(d, DESCRIPTION_MAX, "Description")?;
    }
    if let Some(st) = &patch.status {
        check_status(st)?;
    }
    if let Some(p) = &patch.priority {
        check_priority(p)?;
    }
    // which fields the event announces; the binds below consume the patch
    let sent = [
        patch.title.is_some(),
        patch.status.is_some(),
        patch.priority.is_some(),
        patch.label_ids.is_some(),
        patch.assignee_id.is_some(),
    ];
    let description_changed = patch.description.is_some();
    let mut tx = s.db.begin().await?;
    check_refs(
        &mut tx,
        ws,
        patch.label_ids.as_deref(),
        patch.assignee_id.as_ref().and_then(|a| a.as_deref()),
    )
    .await?;
    let description = patch.description.as_deref().map(|d| seal(&s.keys, task, d));
    sqlx::query(
        "UPDATE tasks SET
           title = coalesce($2, title),
           status = coalesce($3, status),
           priority = coalesce($4, priority),
           description = CASE WHEN $5 THEN $6 ELSE description END,
           assignee_id = CASE WHEN $7 THEN $8 ELSE assignee_id END,
           version = version + 1, updated_at = now()
         WHERE id = $1",
    )
    .bind(task)
    .bind(title)
    .bind(&patch.status)
    .bind(&patch.priority)
    .bind(description.is_some())
    .bind(description.flatten())
    .bind(patch.assignee_id.is_some())
    .bind(patch.assignee_id.flatten())
    .execute(&mut *tx)
    .await?;
    if let Some(labels) = &patch.label_ids {
        set_labels(&mut tx, task, labels).await?;
    }
    let card = card(&mut *tx, task).await?;
    tx.commit().await?;
    let values = [
        ("title", json!(card.title)),
        ("status", json!(card.status)),
        ("priority", json!(card.priority)),
        ("labelIds", json!(card.label_ids)),
        ("assigneeId", json!(card.assignee_id)),
    ];
    let changes = sent
        .into_iter()
        .zip(values)
        .filter(|(present, _)| *present)
        .map(|(_, (field, value))| (field.to_owned(), value))
        .collect();
    announce(
        &s,
        card.project_id,
        &user,
        origin,
        updated(&card, changes, description_changed),
    );
    Ok(Json(card))
}

#[derive(Deserialize)]
struct Move {
    status: String,
    rank: String,
}

async fn move_task(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(task): Path<String>,
    Json(input): Json<Move>,
) -> Result<Json<Card>, ApiError> {
    let task = id(&task)?;
    let at = locate(&s.db, task, &user.id).await?;
    permit(at.role, Role::edit_tasks)?;
    if at.deleted {
        return Err(ApiError::not_found("Task not found"));
    }
    check_status(&input.status)?;
    check_rank(&input.rank)?;
    // one transaction: the row lock keeps another write from landing between
    // the update and the read, so the event's version is this write's
    let mut tx = s.db.begin().await?;
    sqlx::query(
        "UPDATE tasks SET status = $2, rank = $3, version = version + 1, updated_at = now() WHERE id = $1",
    )
    .bind(task)
    .bind(&input.status)
    .bind(&input.rank)
    .execute(&mut *tx)
    .await?;
    let card = card(&mut *tx, task).await?;
    tx.commit().await?;
    let changes = Map::from_iter([
        ("status".to_owned(), json!(card.status)),
        ("rank".to_owned(), json!(card.rank)),
    ]);
    announce(
        &s,
        card.project_id,
        &user,
        origin,
        updated(&card, changes, false),
    );
    Ok(Json(card))
}

async fn remove(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(task): Path<String>,
) -> Result<StatusCode, ApiError> {
    let task = id(&task)?;
    permit(locate(&s.db, task, &user.id).await?.role, Role::edit_tasks)?;
    // deleting a deleted task changes nothing: two tabs may both press Delete
    let deleted: Option<(Uuid, i32)> = sqlx::query_as(
        "UPDATE tasks SET deleted_at = now(), updated_at = now(), version = version + 1
         WHERE id = $1 AND deleted_at IS NULL RETURNING project_id, version",
    )
    .bind(task)
    .fetch_optional(&s.db)
    .await?;
    // a repeated delete changed nothing, so there is nothing to announce
    if let Some((project, version)) = deleted {
        let body = json!({
            "type": "task.deleted", "version": version, "taskId": task, "projectId": project,
        });
        announce(&s, project, &user, origin, body);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn restore(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(task): Path<String>,
) -> Result<Json<Card>, ApiError> {
    let task = id(&task)?;
    permit(locate(&s.db, task, &user.id).await?.role, Role::edit_tasks)?;
    // one transaction, as in move_task, so the card read is this write's
    let mut tx = s.db.begin().await?;
    let restored = sqlx::query(
        "UPDATE tasks SET deleted_at = NULL, updated_at = now(), version = version + 1
         WHERE id = $1 AND deleted_at IS NOT NULL",
    )
    .bind(task)
    .execute(&mut *tx)
    .await?
    .rows_affected()
        > 0;
    let card = card(&mut *tx, task).await?;
    tx.commit().await?;
    // clients dropped the card on delete, so it comes back whole, as the mock does
    if restored {
        announce(&s, card.project_id, &user, origin, created(&card));
    }
    Ok(Json(card))
}
