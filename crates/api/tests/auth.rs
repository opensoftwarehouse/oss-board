mod common;

use axum::http::StatusCode;
use common::{ISSUER, call, jwks_server, sign, state, state_with, token_for};
use sqlx::PgPool;

#[sqlx::test]
async fn no_token_is_401(db: PgPool) {
    let (status, body) = call(&state(db), "GET", "/me", None, None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["code"], "unauthorized");
}

#[sqlx::test]
async fn a_valid_token_signs_in_and_mirrors_the_user(db: PgPool) {
    let app = state_with(db.clone(), jwks_server().await, None);
    let (status, body) = call(&app, "GET", "/me", Some(&token_for("u1", "luan")), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "u1");
    assert_eq!(body["handle"], "luan");

    // a renamed GitHub account updates the mirror on the next request
    call(&app, "GET", "/me", Some(&token_for("u1", "luannzin")), None).await;
    let (handle,): (String,) = sqlx::query_as("SELECT handle FROM users WHERE id = 'u1'")
        .fetch_one(&db)
        .await
        .unwrap();
    assert_eq!(handle, "luannzin");
}

#[sqlx::test]
async fn expired_or_foreign_tokens_are_refused(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    // past the library's 60 s leeway
    let expired = sign("u1", "luan", -120, ISSUER);
    let foreign = sign("u1", "luan", 600, "https://evil.example");
    for token in [expired.as_str(), foreign.as_str(), "not-a-jwt"] {
        let (status, _) = call(&app, "GET", "/me", Some(token), None).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{token}");
    }
}

#[sqlx::test]
async fn an_unreachable_jwks_refuses_instead_of_failing(db: PgPool) {
    let (status, _) = call(
        &state(db),
        "GET",
        "/me",
        Some(&token_for("u1", "luan")),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
