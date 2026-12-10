//! Workspaces, projects and labels.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, patch, post},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use uuid::Uuid;

use crate::{
    AppState,
    access::{Role, any_member, id, is_unique_violation, require},
    auth::CurrentUser,
    error::ApiError,
    realtime::{Origin, announce, workspace_topic},
};

use super::{LABEL_MAX, NAME_MAX, fits};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/workspaces", get(list).post(create))
        .route(
            "/workspaces/{id}/projects",
            get(projects).post(create_project),
        )
        .route("/workspaces/{id}/labels", get(labels).post(create_label))
        .route("/workspaces/{id}/labels/usage", get(label_usage))
        .route("/labels/{id}", patch(update_label).delete(delete_label))
        .route("/labels/{id}/restore", post(restore_label))
}

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    id: Uuid,
    slug: String,
    name: String,
    created_at: DateTime<Utc>,
}

async fn list(
    State(s): State<AppState>,
    user: CurrentUser,
) -> Result<Json<Vec<Workspace>>, ApiError> {
    let rows = sqlx::query_as(
        "SELECT w.id, w.slug, w.name, w.created_at FROM workspaces w
         JOIN memberships m ON m.workspace_id = w.id AND m.user_id = $1
         ORDER BY w.created_at",
    )
    .bind(&user.id)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows))
}

/// Top-level web routes that sit beside `/[workspace]` (apps/web/src/app). A
/// workspace with one of these slugs would be shadowed by the page and never
/// open. Answered as `taken`, the same as a slug someone already has.
const RESERVED_SLUGS: &[&str] = &["api", "invite", "login", "new", "start"];

#[derive(Deserialize)]
struct NewWorkspace {
    name: String,
    slug: String,
}

async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    Json(input): Json<NewWorkspace>,
) -> Result<Json<Workspace>, ApiError> {
    if let Some(list) = &s.signup_allowlist
        && !list.contains(&user.handle.to_lowercase())
    {
        return Err(ApiError::forbidden(
            "This server only lets invited people create workspaces",
        ));
    }
    let name = input.name.trim();
    if name.is_empty() {
        return Err(ApiError::invalid("A workspace needs a name"));
    }
    fits(name, NAME_MAX, "Name")?;
    let slug_ok = input.slug.len() <= 40
        && input
            .slug
            .chars()
            .next()
            .is_some_and(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        && input
            .slug
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-');
    if !slug_ok {
        return Err(ApiError::invalid("Use lowercase letters, digits, -"));
    }
    if RESERVED_SLUGS.contains(&input.slug.as_str()) {
        return Err(ApiError::conflict("taken", "That URL is taken"));
    }
    let mut tx = s.db.begin().await?;
    let workspace: Workspace = sqlx::query_as(
        "INSERT INTO workspaces (slug, name) VALUES ($1, $2) RETURNING id, slug, name, created_at",
    )
    .bind(&input.slug)
    .bind(name)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| {
        if is_unique_violation(&e) {
            ApiError::conflict("taken", "That URL is taken")
        } else {
            e.into()
        }
    })?;
    sqlx::query("INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner')")
        .bind(workspace.id)
        .bind(&user.id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(Json(workspace))
}

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    id: Uuid,
    workspace_id: Uuid,
    key: String,
    slug: String,
    name: String,
}

async fn projects(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(ws): Path<String>,
) -> Result<Json<Vec<Project>>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, any_member).await?;
    let rows = sqlx::query_as(
        "SELECT id, workspace_id, key, lower(key) AS slug, name FROM projects
         WHERE workspace_id = $1 ORDER BY created_at",
    )
    .bind(ws)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
struct NewProject {
    name: String,
    key: String,
}

async fn create_project(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(ws): Path<String>,
    Json(input): Json<NewProject>,
) -> Result<Json<Project>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, Role::manage_projects).await?;
    let name = input.name.trim();
    let key = input.key.trim().to_uppercase();
    if name.is_empty() {
        return Err(ApiError::invalid("A project needs a name"));
    }
    fits(name, NAME_MAX, "Name")?;
    let key_ok = (2..=10).contains(&key.len())
        && key.starts_with(|c: char| c.is_ascii_uppercase())
        && key
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit());
    if !key_ok {
        return Err(ApiError::invalid("Use 2 to 10 letters or digits"));
    }
    let project = sqlx::query_as(
        "INSERT INTO projects (workspace_id, key, name) VALUES ($1, $2, $3)
         RETURNING id, workspace_id, key, lower(key) AS slug, name",
    )
    .bind(ws)
    .bind(&key)
    .bind(name)
    .fetch_one(&s.db)
    .await
    .map_err(|e| {
        if is_unique_violation(&e) {
            ApiError::conflict("taken", format!("Key {key} is taken"))
        } else {
            e.into()
        }
    })?;
    let body = json!({ "type": "project.created", "project": &project });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(project))
}

const LABEL_COLORS: [&str; 9] = [
    "gray", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink",
];

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Label {
    id: Uuid,
    workspace_id: Uuid,
    name: String,
    color: String,
}

async fn labels(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(ws): Path<String>,
) -> Result<Json<Vec<Label>>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, any_member).await?;
    let rows = sqlx::query_as(
        "SELECT id, workspace_id, name, color FROM labels
         WHERE workspace_id = $1 AND deleted_at IS NULL ORDER BY name",
    )
    .bind(ws)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows))
}

/// How many live tasks carry each label, for the labels page. Labels on no
/// task are left out, so the client reads a missing id as zero.
async fn label_usage(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(ws): Path<String>,
) -> Result<Json<HashMap<Uuid, i64>>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, any_member).await?;
    let rows: Vec<(Uuid, i64)> = sqlx::query_as(
        "SELECT tl.label_id, count(*) FROM task_labels tl
         JOIN labels l ON l.id = tl.label_id AND l.workspace_id = $1 AND l.deleted_at IS NULL
         JOIN tasks t ON t.id = tl.task_id AND t.deleted_at IS NULL
         GROUP BY tl.label_id",
    )
    .bind(ws)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows.into_iter().collect()))
}

#[derive(Deserialize)]
struct LabelInput {
    name: Option<String>,
    color: Option<String>,
}

fn check_color(color: &Option<String>) -> Result<(), ApiError> {
    match color {
        Some(c) if !LABEL_COLORS.contains(&c.as_str()) => Err(ApiError::invalid("Unknown colour")),
        _ => Ok(()),
    }
}

async fn create_label(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(ws): Path<String>,
    Json(input): Json<LabelInput>,
) -> Result<Json<Label>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    let name = input.name.as_deref().map(str::trim).unwrap_or_default();
    if name.is_empty() {
        return Err(ApiError::invalid("A label needs a name"));
    }
    fits(name, LABEL_MAX, "Name")?;
    check_color(&input.color)?;
    let label: Label = sqlx::query_as(
        "INSERT INTO labels (workspace_id, name, color) VALUES ($1, $2, $3)
         RETURNING id, workspace_id, name, color",
    )
    .bind(ws)
    .bind(name)
    .bind(input.color.as_deref().unwrap_or("gray"))
    .fetch_one(&s.db)
    .await?;
    let body = json!({ "type": "label.created", "label": &label });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(label))
}

async fn update_label(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(label): Path<String>,
    Json(input): Json<LabelInput>,
) -> Result<Json<Label>, ApiError> {
    let label = id(&label)?;
    let ws = label_workspace(&s, label, false).await?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    let name = input.name.as_deref().map(str::trim);
    if name == Some("") {
        return Err(ApiError::invalid("A label needs a name"));
    }
    if let Some(n) = name {
        fits(n, LABEL_MAX, "Name")?;
    }
    check_color(&input.color)?;
    let label: Label = sqlx::query_as(
        "UPDATE labels SET name = coalesce($2, name), color = coalesce($3, color) WHERE id = $1
         RETURNING id, workspace_id, name, color",
    )
    .bind(label)
    .bind(name)
    .bind(&input.color)
    .fetch_one(&s.db)
    .await?;
    let body = json!({ "type": "label.updated", "label": &label });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(label))
}

/// The workspace of a label; a deleted one counts only when `deleted` says so.
async fn label_workspace(s: &AppState, label: Uuid, deleted: bool) -> Result<Uuid, ApiError> {
    let ws: Option<(Uuid,)> = sqlx::query_as(
        "SELECT workspace_id FROM labels WHERE id = $1 AND (deleted_at IS NULL OR $2)",
    )
    .bind(label)
    .bind(deleted)
    .fetch_optional(&s.db)
    .await?;
    ws.map(|(ws,)| ws)
        .ok_or_else(|| ApiError::not_found("Label not found"))
}

async fn delete_label(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(label): Path<String>,
) -> Result<StatusCode, ApiError> {
    let label = id(&label)?;
    let ws = label_workspace(&s, label, true).await?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    // two tabs may both press Delete: the second changes nothing
    let deleted =
        sqlx::query("UPDATE labels SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL")
            .bind(label)
            .execute(&s.db)
            .await?
            .rows_affected()
            > 0;
    if deleted {
        let body = json!({ "type": "label.deleted", "labelId": label, "workspaceId": ws });
        announce(&s, &workspace_topic(ws), &user, origin, body);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn restore_label(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(label): Path<String>,
) -> Result<Json<Label>, ApiError> {
    let label = id(&label)?;
    let ws = label_workspace(&s, label, true).await?;
    require(&s.db, ws, &user.id, Role::edit_tasks).await?;
    let restored: Option<Label> = sqlx::query_as(
        "UPDATE labels SET deleted_at = NULL WHERE id = $1 AND deleted_at IS NOT NULL
         RETURNING id, workspace_id, name, color",
    )
    .bind(label)
    .fetch_optional(&s.db)
    .await?;
    let Some(restored) = restored else {
        // restoring a live label changes nothing; answer with it as it is
        let live = sqlx::query_as("SELECT id, workspace_id, name, color FROM labels WHERE id = $1")
            .bind(label)
            .fetch_one(&s.db)
            .await?;
        return Ok(Json(live));
    };
    // clients dropped it on delete, so it comes back as a new label, with the
    // task links it kept; `restored` tells them boards fetched meanwhile lack it
    let body = json!({ "type": "label.created", "label": &restored, "restored": true });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(restored))
}
