//! Personal access tokens (ADR 0007): created and revoked by their owner,
//! stored as a hash, the secret shown once. Checking them on requests comes
//! with MCP (phase 5).

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{delete, get},
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::AssertSqlSafe;
use uuid::Uuid;

use crate::{
    AppState,
    access::{hash_secret, id, new_secret},
    auth::CurrentUser,
    error::ApiError,
};

use super::{NAME_MAX, fits};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/me/tokens", get(list).post(create))
        .route("/me/tokens/{id}", delete(revoke))
}

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
struct Token {
    id: Uuid,
    name: String,
    scope: String,
    created_at: DateTime<Utc>,
    expires_at: Option<DateTime<Utc>>,
    last_used_at: Option<DateTime<Utc>>,
}

const TOKEN: &str = "id, name, scope, created_at, expires_at, last_used_at";

async fn list(State(s): State<AppState>, user: CurrentUser) -> Result<Json<Vec<Token>>, ApiError> {
    let rows = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {TOKEN} FROM access_tokens WHERE user_id = $1 ORDER BY created_at"
    )))
    .bind(&user.id)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewToken {
    name: String,
    scope: String,
    expires_at: Option<DateTime<Utc>>,
}

#[derive(Serialize)]
struct Created {
    token: Token,
    secret: String,
}

async fn create(
    State(s): State<AppState>,
    user: CurrentUser,
    Json(input): Json<NewToken>,
) -> Result<Json<Created>, ApiError> {
    let name = input.name.trim();
    if name.is_empty() {
        return Err(ApiError::invalid("A token needs a name"));
    }
    fits(name, NAME_MAX, "Name")?;
    if !matches!(input.scope.as_str(), "read" | "write") {
        return Err(ApiError::invalid("Unknown scope"));
    }
    // the prefix lets secret scanners and people recognise a leaked token
    let secret = new_secret("oss_");
    let token = sqlx::query_as(AssertSqlSafe(format!(
        "INSERT INTO access_tokens (user_id, name, scope, token_hash, expires_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING {TOKEN}"
    )))
    .bind(&user.id)
    .bind(name)
    .bind(&input.scope)
    .bind(hash_secret(&secret))
    .bind(input.expires_at)
    .fetch_one(&s.db)
    .await?;
    Ok(Json(Created { token, secret }))
}

async fn revoke(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(token): Path<String>,
) -> Result<StatusCode, ApiError> {
    let token = id(&token)?;
    // someone else's token reads as missing, so ids leak nothing
    let gone = sqlx::query("DELETE FROM access_tokens WHERE id = $1 AND user_id = $2")
        .bind(token)
        .bind(&user.id)
        .execute(&s.db)
        .await?;
    if gone.rows_affected() == 0 {
        return Err(ApiError::not_found("Token not found"));
    }
    Ok(StatusCode::NO_CONTENT)
}
