pub mod access;
pub mod auth;
pub mod config;
pub mod crypto;
pub mod error;
pub mod mcp;
pub mod rank;
pub mod realtime;
mod routes;

use std::{sync::Arc, time::Duration};

use axum::{
    Json, Router,
    body::Body,
    extract::State,
    http::{Request, StatusCode, Uri},
    routing::get,
};
use serde_json::{Value, json};
use sqlx::{Connection, PgPool, postgres::PgPoolOptions};
use tower_http::{
    timeout::TimeoutLayer,
    trace::{DefaultOnResponse, TraceLayer},
};
use tracing::Level;

use crate::{auth::Verifier, crypto::Keyring, error::ApiError, realtime::Realtime};

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub keys: Arc<Keyring>,
    pub auth: Arc<Verifier>,
    /// lowercase GitHub handles that may create workspaces; None lets anyone
    pub signup_allowlist: Option<Arc<Vec<String>>>,
    pub realtime: Arc<dyn Realtime>,
}

/// Lazy, so the server starts while Postgres is still booting; /health tells
/// the truth. A connection that can't be had in 3 s is an error, not a wait:
/// sqlx's default is 30 s, longer than the request timeout below, which turned
/// "database down" into a silent timeout.
///
/// sqlx pings every connection it hands out by default, one round trip per
/// query since each query takes its own. Only a connection idle long enough to
/// have been dropped by the server or a proxy is pinged here.
pub fn pool(database_url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(10)
        .acquire_timeout(Duration::from_secs(3))
        .test_before_acquire(false)
        .before_acquire(|conn, meta| {
            Box::pin(async move {
                if meta.idle_for > Duration::from_secs(30) {
                    conn.ping().await?;
                }
                Ok(true)
            })
        })
        .connect_lazy(database_url)
}

/// The REST routes behind their timeout: what browsers call, and what the
/// MCP tools call in process (`mcp.rs`).
fn rest(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/me", get(me))
        .merge(routes::routes())
        // a hung query must not hold a connection forever. The socket and MCP
        // routes are added outside this layer: their connections stay open.
        // 503, not 408: a 408 invites the client to resend, and a resent POST can create twice
        .layer(TimeoutLayer::with_status_code(
            StatusCode::SERVICE_UNAVAILABLE,
            Duration::from_secs(10),
        ))
        .with_state(state)
}

pub fn router(state: AppState) -> Router {
    let rest = rest(state.clone());
    Router::new()
        .merge(rest.clone())
        // an upload of up to 5 MB on a slow link outlasts the 10 s above; its
        // own, longer limit still ends a stalled one (ADR 0024)
        .merge(
            routes::attachments::routes()
                .layer(TimeoutLayer::with_status_code(
                    StatusCode::SERVICE_UNAVAILABLE,
                    Duration::from_secs(60),
                ))
                .with_state(state.clone()),
        )
        .merge(routes::ws::routes().with_state(state.clone()))
        .merge(mcp::routes(state, rest))
        // outermost, so it also logs the 503 the timeout answers with; inside the
        // timeout it was dropped mid-request and logged nothing. tower-http logs
        // at DEBUG by default: one INFO line per request instead
        .layer(
            TraceLayer::new_for_http()
                .make_span_with(|req: &Request<Body>| {
                    tracing::info_span!(
                        "request",
                        method = %req.method(),
                        uri = %loggable(req.uri()),
                        version = ?req.version(),
                    )
                })
                .on_response(DefaultOnResponse::new().level(Level::INFO)),
        )
}

/// The request path as logs may keep it. An invite's secret travels in its
/// accept path, and logs outlive links: anyone reading them could join.
fn loggable(uri: &Uri) -> String {
    let path = uri.path();
    match path
        .strip_prefix("/invites/")
        .and_then(|rest| rest.strip_suffix("/accept"))
    {
        Some(_) => "/invites/{token}/accept".into(),
        None => path.into(),
    }
}

/// GET /me: the signed-in user, as the token and the users row describe
/// them, plus their cursor skin (null until they pick one).
async fn me(State(s): State<AppState>, user: auth::CurrentUser) -> Result<Json<Value>, ApiError> {
    let (cursor,): (Option<Value>,) = sqlx::query_as("SELECT cursor FROM users WHERE id = $1")
        .bind(&user.id)
        .fetch_optional(&s.db)
        .await?
        .unwrap_or((None,));
    let mut body = serde_json::to_value(&user).unwrap_or_default();
    body["cursor"] = cursor.unwrap_or(Value::Null);
    Ok(Json(body))
}

/// Up and able to reach the database: what a deploy health check needs.
async fn health(State(state): State<AppState>) -> Result<Json<Value>, ApiError> {
    sqlx::query("SELECT 1").execute(&state.db).await?;
    Ok(Json(json!({ "status": "ok" })))
}

#[cfg(test)]
mod tests {
    use super::loggable;

    // Regression: the trace span logged the raw URI at INFO, so every invite
    // accept wrote a live link secret to the logs. Found in an audit on
    // 2026-12-10.
    #[test]
    fn logs_never_carry_an_invite_secret() {
        let uri = "/invites/s3cr3t-link/accept".parse().unwrap();
        assert_eq!(loggable(&uri), "/invites/{token}/accept");
        let uri = "/tasks/42?x=1".parse().unwrap();
        assert_eq!(loggable(&uri), "/tasks/42");
    }
}
