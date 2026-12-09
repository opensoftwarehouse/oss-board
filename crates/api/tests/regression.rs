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

// The fix above made the two rows swap the handle on every request: the
// stale row's token keeps the old login until its owner signs in again, so
// it took the handle back, and the newcomer took it again. Each one saw its
// handle flip between the login and a placeholder, and an invite for the
// login could be accepted by whoever held it at that moment.
#[sqlx::test]
async fn a_row_that_lost_a_handle_does_not_take_it_back(db: PgPool) {
    let app = state_with(db.clone(), jwks_server().await, None);
    let stale = token_for("u_a", "x");
    let newcomer = token_for("u_b", "x");
    call(&app, "GET", "/me", Some(&stale), None).await;
    for _ in 0..3 {
        let (_, b) = call(&app, "GET", "/me", Some(&newcomer), None).await;
        assert_eq!(b["handle"], "x");
        let (status, a) = call(&app, "GET", "/me", Some(&stale), None).await;
        assert_eq!(status, StatusCode::OK, "{a}");
        assert_eq!(a["handle"], "~u_a");
    }
}
