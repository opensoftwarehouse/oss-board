// One test per fixed bug in the API (docs/testing.md, "The regression rule").
mod common;

use axum::http::StatusCode;
use common::{call, call_raw, jwks_server, state_with, token_for};
use futures_util::future::join_all;
use serde_json::json;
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

// Parallel uploads passed the 20-image cap. Each upload counted the task's
// images and then inserted, with nothing between the two, so a paste of
// several images (the web uploads them at once) could all see 19 and all
// insert. Found in review on 2026-12-09.
#[sqlx::test]
async fn parallel_uploads_stop_at_twenty_images(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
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
    let (_, task) = call(
        &app,
        "POST",
        &format!("/projects/{}/tasks", project["id"].as_str().unwrap()),
        Some(&owner),
        Some(json!({ "title": "Screenshots" })),
    )
    .await;
    let path = format!("/tasks/{}/attachments", task["id"].as_str().unwrap());
    let png = b"\x89PNG\r\n\x1a\nnot really pixels".to_vec();

    let uploads = (0..30).map(|_| call_raw(&app, "POST", &path, &owner, png.clone()));
    let ok = join_all(uploads)
        .await
        .into_iter()
        .filter(|(status, _, _)| *status == StatusCode::OK)
        .count();
    assert_eq!(ok, 20);
}

/// A workspace with one project, owned by `u_owner`; returns its ids.
async fn workspace(app: &api::AppState, owner: &str) -> (String, String) {
    let (_, ws) = call(
        app,
        "POST",
        "/workspaces",
        Some(owner),
        Some(json!({ "name": "OSS House", "slug": "oss-house" })),
    )
    .await;
    let ws = ws["id"].as_str().unwrap().to_owned();
    let (_, project) = call(
        app,
        "POST",
        &format!("/workspaces/{ws}/projects"),
        Some(owner),
        Some(json!({ "name": "OSS", "key": "oss" })),
    )
    .await;
    (ws, project["id"].as_str().unwrap().to_owned())
}

// A viewer could read every live invite link, admin ones included, and join
// from a second GitHub account as admin: GET invites only asked for a member.
// Found in an audit on 2026-12-10.
#[sqlx::test]
async fn a_viewer_cannot_read_invite_links(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
    let (ws, _) = workspace(&app, &owner).await;
    let invites = format!("/workspaces/{ws}/invites");
    let (_, viewer_link) = call(
        &app,
        "POST",
        &invites,
        Some(&owner),
        Some(json!({ "kind": "link", "role": "viewer" })),
    )
    .await;
    let viewer = token_for("u_viewer", "viewer");
    let accept = format!("/invites/{}/accept", viewer_link["token"].as_str().unwrap());
    let (status, _) = call(&app, "POST", &accept, Some(&viewer), None).await;
    assert_eq!(status, StatusCode::OK);
    call(
        &app,
        "POST",
        &invites,
        Some(&owner),
        Some(json!({ "kind": "link", "role": "admin" })),
    )
    .await;

    let (status, body) = call(&app, "GET", &invites, Some(&viewer), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN, "{body}");
    let (status, list) = call(&app, "GET", &invites, Some(&owner), None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(list[0]["token"].is_string());
}

// A rank of the largest integer part followed by many `z` made the server
// recurse once per character and overflow its stack, which aborts the whole
// process for everyone. Found in an audit on 2026-12-10.
#[sqlx::test]
async fn a_hostile_rank_is_refused(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
    let (_, project) = workspace(&app, &owner).await;
    let rank = "z".repeat(27 + 5000);
    let (status, body) = call(
        &app,
        "POST",
        &format!("/projects/{project}/tasks"),
        Some(&owner),
        Some(json!({ "title": "Card", "rank": rank })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "{body}");
}

// Titles, descriptions and names had no cap besides the 2 MB body limit, and
// every board load and realtime event carries them to every member. Found in
// an audit on 2026-12-10.
#[sqlx::test]
async fn texts_longer_than_their_cap_are_refused(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
    let (ws, project) = workspace(&app, &owner).await;
    let tasks = format!("/projects/{project}/tasks");
    let (status, _) = call(
        &app,
        "POST",
        &tasks,
        Some(&owner),
        Some(json!({ "title": "x".repeat(501) })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    let (status, task) = call(
        &app,
        "POST",
        &tasks,
        Some(&owner),
        Some(json!({ "title": "é".repeat(500) })),
    )
    .await;
    assert_eq!(
        status,
        StatusCode::OK,
        "500 characters fit, whatever their bytes"
    );
    let (status, _) = call(
        &app,
        "PATCH",
        &format!("/tasks/{}", task["id"].as_str().unwrap()),
        Some(&owner),
        Some(json!({ "description": "x".repeat(100_001) })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    let (status, _) = call(
        &app,
        "POST",
        &format!("/workspaces/{ws}/labels"),
        Some(&owner),
        Some(json!({ "name": "x".repeat(61), "color": "red" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

/// Creates a link invite for `role` and returns its token.
async fn link(app: &api::AppState, owner: &str, ws: &str, role: &str) -> String {
    let (_, invite) = call(
        app,
        "POST",
        &format!("/workspaces/{ws}/invites"),
        Some(owner),
        Some(json!({ "kind": "link", "role": role })),
    )
    .await;
    invite["token"].as_str().unwrap().to_owned()
}

// The same person accepting two invites to one workspace at once: both read
// "not a member" outside the transaction, and the second insert failed as a
// 500 on the unique key. Races, so it tries several people. Found in an audit
// on 2026-12-10.
#[sqlx::test]
async fn two_invites_accepted_at_once_both_succeed(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
    let (ws, _) = workspace(&app, &owner).await;
    for n in 0..10 {
        let guest = token_for(&format!("u_guest{n}"), &format!("guest{n}"));
        let (a, b) = (
            link(&app, &owner, &ws, "member").await,
            link(&app, &owner, &ws, "viewer").await,
        );
        let accepts = [a, b].map(|t| {
            let path = format!("/invites/{t}/accept");
            let (app, guest) = (app.clone(), guest.clone());
            async move { call(&app, "POST", &path, Some(&guest), None).await.0 }
        });
        for status in join_all(accepts).await {
            assert_eq!(status, StatusCode::OK);
        }
    }
}

// An admin's removal raced an owner's promotion of the same person: the
// admin's check read "member" before the promotion committed, then deleted an
// owner, which admins may never do. Races, so it tries several times. Found in
// an audit on 2026-12-10.
#[sqlx::test]
async fn an_admin_never_removes_an_owner_mid_promotion(db: PgPool) {
    let app = state_with(db, jwks_server().await, None);
    let owner = token_for("u_owner", "owner");
    let (ws, _) = workspace(&app, &owner).await;
    let admin = token_for("u_admin", "admin");
    let t = link(&app, &owner, &ws, "admin").await;
    call(
        &app,
        "POST",
        &format!("/invites/{t}/accept"),
        Some(&admin),
        None,
    )
    .await;
    for n in 0..20 {
        let guest = token_for(&format!("u_p{n}"), &format!("p{n}"));
        let t = link(&app, &owner, &ws, "member").await;
        call(
            &app,
            "POST",
            &format!("/invites/{t}/accept"),
            Some(&guest),
            None,
        )
        .await;
        let (_, members) = call(
            &app,
            "GET",
            &format!("/workspaces/{ws}/members"),
            Some(&owner),
            None,
        )
        .await;
        let m = members
            .as_array()
            .unwrap()
            .iter()
            .find(|m| m["userId"] == format!("u_p{n}"))
            .unwrap()["id"]
            .as_str()
            .unwrap()
            .to_owned();
        let path = format!("/memberships/{m}");
        let (promote, remove) = tokio::join!(
            call(
                &app,
                "PATCH",
                &path,
                Some(&owner),
                Some(json!({ "role": "owner" }))
            ),
            call(&app, "DELETE", &path, Some(&admin), None),
        );
        assert!(
            !(promote.0 == StatusCode::OK && remove.0 == StatusCode::NO_CONTENT),
            "round {n}: promoted to owner, then removed by an admin"
        );
    }
}
