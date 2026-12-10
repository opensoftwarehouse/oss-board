// Personal access tokens as credentials (ADR 0007): a `oss_…` bearer acts as
// its owner, within its scope, until it expires or is revoked.
mod common;

use api::AppState;
use axum::http::StatusCode;
use common::{call, jwks_server, state_with, token_for};
use serde_json::{Value, json};
use sqlx::PgPool;

struct World {
    app: AppState,
    db: PgPool,
    owner: String,
    project: String,
}

async fn world(db: PgPool) -> World {
    let app = state_with(db.clone(), jwks_server().await, None);
    let owner = token_for("u_di0rio", "di0rio");
    let (_, ws) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&owner),
        Some(json!({ "name": "OSS House", "slug": "oss-house" })),
    )
    .await;
    let (_, project) = call(
        &app,
        "POST",
        &format!("/workspaces/{}/projects", ws["id"].as_str().unwrap()),
        Some(&owner),
        Some(json!({ "name": "OSS", "key": "oss" })),
    )
    .await;
    World {
        app,
        db,
        owner,
        project: project["id"].as_str().unwrap().to_owned(),
    }
}

/// Creates a token for the owner and returns (secret, id).
async fn pat(w: &World, scope: &str, expires_at: Value) -> (String, String) {
    let (status, created) = call(
        &w.app,
        "POST",
        "/me/tokens",
        Some(&w.owner),
        Some(json!({ "name": "bot", "scope": scope, "expiresAt": expires_at })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{created}");
    (
        created["secret"].as_str().unwrap().to_owned(),
        created["token"]["id"].as_str().unwrap().to_owned(),
    )
}

#[sqlx::test]
async fn a_token_acts_as_its_owner(db: PgPool) {
    let w = world(db).await;
    let (secret, _) = pat(&w, "write", Value::Null).await;
    let (status, me) = call(&w.app, "GET", "/me", Some(&secret), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(me["handle"], "di0rio");

    let (status, task) = call(
        &w.app,
        "POST",
        &format!("/projects/{}/tasks", w.project),
        Some(&secret),
        Some(json!({ "title": "from a bot" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{task}");
}

#[sqlx::test]
async fn a_read_token_cannot_write(db: PgPool) {
    let w = world(db).await;
    let (secret, _) = pat(&w, "read", Value::Null).await;
    let tasks = format!("/projects/{}/tasks", w.project);
    let (status, _) = call(&w.app, "GET", &tasks, Some(&secret), None).await;
    assert_eq!(status, StatusCode::OK);
    let (status, body) = call(
        &w.app,
        "POST",
        &tasks,
        Some(&secret),
        Some(json!({ "title": "nope" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(body["code"], "forbidden");
}

#[sqlx::test]
async fn revoked_expired_and_unknown_tokens_are_refused(db: PgPool) {
    let w = world(db).await;
    let (revoked, id) = pat(&w, "write", Value::Null).await;
    call(
        &w.app,
        "DELETE",
        &format!("/me/tokens/{id}"),
        Some(&w.owner),
        None,
    )
    .await;
    let (expired, _) = pat(&w, "write", json!("2020-01-01T00:00:00Z")).await;
    for secret in [revoked.as_str(), expired.as_str(), "oss_not-a-real-token"] {
        let (status, _) = call(&w.app, "GET", "/me", Some(secret), None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{secret}");
    }
}

#[sqlx::test]
async fn a_token_cannot_manage_tokens(db: PgPool) {
    // a leaked token must not be able to mint a longer-lived one, or list them
    let w = world(db).await;
    let (secret, _) = pat(&w, "write", Value::Null).await;
    let (status, _) = call(
        &w.app,
        "POST",
        "/me/tokens",
        Some(&secret),
        Some(json!({ "name": "forever", "scope": "write" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(&w.app, "GET", "/me/tokens", Some(&secret), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[sqlx::test]
async fn using_a_token_records_when(db: PgPool) {
    let w = world(db).await;
    let (secret, id) = pat(&w, "read", Value::Null).await;
    call(&w.app, "GET", "/me", Some(&secret), None).await;
    let used: Option<chrono::DateTime<chrono::Utc>> =
        sqlx::query_scalar("SELECT last_used_at FROM access_tokens WHERE id = $1::uuid")
            .bind(&id)
            .fetch_one(&w.db)
            .await
            .unwrap();
    assert!(used.is_some());
}

// Every request stamped last_used_at, and one MCP tool call makes several
// in-process requests, each a row-locking write on the same token. Now at most
// one stamp a minute. Found in an audit on 2026-12-10.
#[sqlx::test]
async fn a_token_used_again_within_a_minute_is_not_stamped_again(db: PgPool) {
    let w = world(db).await;
    let (secret, id) = pat(&w, "read", Value::Null).await;
    let stamped = || async {
        sqlx::query_scalar::<_, Option<chrono::DateTime<chrono::Utc>>>(
            "SELECT last_used_at FROM access_tokens WHERE id = $1::uuid",
        )
        .bind(&id)
        .fetch_one(&w.db)
        .await
        .unwrap()
    };
    call(&w.app, "GET", "/me", Some(&secret), None).await;
    let first = stamped().await;
    call(&w.app, "GET", "/me", Some(&secret), None).await;
    assert_eq!(stamped().await, first);
}
