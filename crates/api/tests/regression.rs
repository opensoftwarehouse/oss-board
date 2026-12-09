// One test per fixed bug in the API (docs/testing.md, "The regression rule").
mod common;

use axum::http::StatusCode;
use common::{call, jwks_server, state_with, token_for};
use sqlx::PgPool;

// Handle taken by a stale row. GitHub user A renames, user B takes A's old
// login, and B's first request failed with 500 (`users_handle_key`) on every
// call until A signed in again. Seen on 2026-12-09 with a leftover test row.
#[sqlx::test]
async fn a_handle_held_by_a_stale_row_does_not_lock_its_new_owner_out(db: PgPool) {
    let app = state_with(db.clone(), jwks_server().await, None);
    let (status, _) = call(&app, "GET", "/me", Some(&token_for("u_a", "di0rio")), None).await;
    assert_eq!(status, StatusCode::OK);

    let (status, me) = call(&app, "GET", "/me", Some(&token_for("u_b", "Di0rio")), None).await;
    assert_eq!(status, StatusCode::OK, "{me}");
    assert_eq!(me["handle"], "Di0rio");

    // A comes back under a new login and gets it, B keeps the old one
    let (status, me) = call(
        &app,
        "GET",
        "/me",
        Some(&token_for("u_a", "a-renamed")),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{me}");
    assert_eq!(me["handle"], "a-renamed");
}
