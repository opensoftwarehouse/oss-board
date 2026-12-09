// The REST routes end to end, through the real router, auth and database.
mod common;

use api::AppState;
use axum::http::StatusCode;
use common::{call, call_raw, jwks_server, state_with, token_for};
use serde_json::{Value, json};
use sqlx::PgPool;

struct World {
    app: AppState,
    owner: String,
    ws: String,
    project: String,
}

async fn app(db: &PgPool) -> AppState {
    state_with(db.clone(), jwks_server().await, None)
}

/// Signs `handle` in (their id is `u_<handle>`) and returns the token.
fn who(handle: &str) -> String {
    token_for(&format!("u_{handle}"), handle)
}

async fn world(db: PgPool) -> World {
    let app = app(&db).await;
    let owner = who("di0rio");
    let (status, ws) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&owner),
        Some(json!({ "name": "OSS House", "slug": "oss-house" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{ws}");
    let ws = ws["id"].as_str().unwrap().to_owned();
    let (status, project) = call(
        &app,
        "POST",
        &format!("/workspaces/{ws}/projects"),
        Some(&owner),
        Some(json!({ "name": "OSS", "key": "oss" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{project}");
    World {
        app,
        owner,
        ws,
        project: project["id"].as_str().unwrap().to_owned(),
    }
}

/// Puts `handle` in the workspace with `role`, through a link invite.
async fn join(w: &World, handle: &str, role: &str) -> String {
    let (_, invite) = call(
        &w.app,
        "POST",
        &format!("/workspaces/{}/invites", w.ws),
        Some(&w.owner),
        Some(json!({ "kind": "link", "role": role })),
    )
    .await;
    let token = who(handle);
    let (status, _) = call(
        &w.app,
        "POST",
        &format!("/invites/{}/accept", invite["token"].as_str().unwrap()),
        Some(&token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    token
}

async fn task(w: &World, token: &str, body: Value) -> (StatusCode, Value) {
    call(
        &w.app,
        "POST",
        &format!("/projects/{}/tasks", w.project),
        Some(token),
        Some(body),
    )
    .await
}

#[sqlx::test]
async fn the_creator_owns_the_workspace_and_slugs_are_unique(db: PgPool) {
    let w = world(db).await;
    let (_, list) = call(&w.app, "GET", "/workspaces", Some(&w.owner), None).await;
    assert_eq!(list[0]["slug"], "oss-house");
    let (_, members) = call(
        &w.app,
        "GET",
        &format!("/workspaces/{}/members", w.ws),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(members[0]["role"], "owner");
    assert_eq!(members[0]["user"]["handle"], "di0rio");

    let (status, body) = call(
        &w.app,
        "POST",
        "/workspaces",
        Some(&who("luan")),
        Some(json!({ "name": "x", "slug": "oss-house" })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["code"], "taken");
}

#[sqlx::test]
async fn slugs_that_name_app_routes_are_taken(db: PgPool) {
    // /new, /start, /invite… are pages; a workspace with that slug could never be opened
    let app = app(&db).await;
    for slug in ["new", "start", "invite", "login", "api"] {
        let (status, body) = call(
            &app,
            "POST",
            "/workspaces",
            Some(&who("di0rio")),
            Some(json!({ "name": "x", "slug": slug })),
        )
        .await;
        assert_eq!(status, StatusCode::CONFLICT, "{slug}");
        assert_eq!(body["code"], "taken", "{slug}");
    }
}

#[sqlx::test]
async fn the_allowlist_decides_who_creates_workspaces(db: PgPool) {
    let app = state_with(db, jwks_server().await, Some(vec!["di0rio"]));
    let body = json!({ "name": "x", "slug": "x" });
    let (status, _) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&who("luan")),
        Some(body.clone()),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&who("Di0rio")),
        Some(body),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

#[sqlx::test]
async fn tasks_get_numbers_ranks_and_encrypted_descriptions(db: PgPool) {
    let w = world(db.clone()).await;
    let (status, first) = task(
        &w,
        &w.owner,
        json!({ "title": " First ", "status": "todo", "description": "secret plan" }),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{first}");
    let (_, second) = task(&w, &w.owner, json!({ "title": "Second", "status": "todo" })).await;
    assert_eq!(first["identifier"], "OSS-1");
    assert_eq!(first["title"], "First");
    assert_eq!(second["number"], 2);
    assert!(second["rank"].as_str() > first["rank"].as_str());
    assert!(first.get("description").is_none());

    let id = first["id"].as_str().unwrap();
    let (_, detail) = call(&w.app, "GET", &format!("/tasks/{id}"), Some(&w.owner), None).await;
    assert_eq!(detail["description"], "secret plan");
    // what Postgres holds is ciphertext
    let (raw,): (Vec<u8>,) = sqlx::query_as("SELECT description FROM tasks WHERE id = $1::uuid")
        .bind(id)
        .fetch_one(&db)
        .await
        .unwrap();
    assert!(!String::from_utf8_lossy(&raw).contains("secret plan"));

    let (_, list) = call(
        &w.app,
        "GET",
        &format!("/projects/{}/tasks", w.project),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(list.as_array().unwrap().len(), 2);
}

#[sqlx::test]
async fn concurrent_creates_get_distinct_numbers_and_ranks(db: PgPool) {
    let w = world(db).await;
    let path = format!("/projects/{}/tasks", w.project);
    // spawned, so the creates really overlap on separate connections
    let handles: Vec<_> = (0..8)
        .map(|i| {
            let (app, token, path) = (w.app.clone(), w.owner.clone(), path.clone());
            tokio::spawn(async move {
                call(
                    &app,
                    "POST",
                    &path,
                    Some(&token),
                    Some(json!({ "title": format!("t{i}"), "status": "todo" })),
                )
                .await
            })
        })
        .collect();
    let mut results = Vec::new();
    for h in handles {
        results.push(h.await.unwrap());
    }
    let mut numbers: Vec<i64> = results
        .iter()
        .map(|(_, t)| t["number"].as_i64().unwrap())
        .collect();
    let mut ranks: Vec<String> = results
        .iter()
        .map(|(_, t)| t["rank"].as_str().unwrap().to_owned())
        .collect();
    numbers.sort();
    ranks.sort();
    ranks.dedup();
    assert_eq!(numbers, (1..=8).collect::<Vec<_>>());
    assert_eq!(ranks.len(), 8);
}

#[sqlx::test]
async fn updates_bump_the_version_and_null_clears_the_assignee(db: PgPool) {
    let w = world(db).await;
    let (_, t) = task(
        &w,
        &w.owner,
        json!({ "title": "T", "assigneeId": "u_di0rio" }),
    )
    .await;
    let id = t["id"].as_str().unwrap();
    assert_eq!(t["assigneeId"], "u_di0rio");
    let (status, t2) = call(
        &w.app,
        "PATCH",
        &format!("/tasks/{id}"),
        Some(&w.owner),
        Some(json!({ "assigneeId": null, "priority": "high" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{t2}");
    assert_eq!(t2["assigneeId"], Value::Null);
    assert_eq!(t2["priority"], "high");
    assert_eq!(t2["version"], 2);

    let (status, _) = call(
        &w.app,
        "PATCH",
        &format!("/tasks/{id}"),
        Some(&w.owner),
        Some(json!({ "assigneeId": "u_stranger" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[sqlx::test]
async fn move_delete_and_restore_keep_number_and_rank(db: PgPool) {
    let w = world(db).await;
    let (_, t) = task(&w, &w.owner, json!({ "title": "T" })).await;
    let id = t["id"].as_str().unwrap();
    let (_, moved) = call(
        &w.app,
        "POST",
        &format!("/tasks/{id}/move"),
        Some(&w.owner),
        Some(json!({ "status": "done", "rank": "a5" })),
    )
    .await;
    assert_eq!(moved["status"], "done");
    for _ in 0..2 {
        let (status, _) = call(
            &w.app,
            "DELETE",
            &format!("/tasks/{id}"),
            Some(&w.owner),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }
    let (status, _) = call(&w.app, "GET", &format!("/tasks/{id}"), Some(&w.owner), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (_, restored) = call(
        &w.app,
        "POST",
        &format!("/tasks/{id}/restore"),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(restored["number"], 1);
    assert_eq!(restored["rank"], "a5");
    assert_eq!(restored["version"], 4);
}

#[sqlx::test]
async fn viewers_read_and_strangers_see_nothing(db: PgPool) {
    let w = world(db).await;
    let viewer = join(&w, "caio", "viewer").await;
    let (status, _) = call(
        &w.app,
        "GET",
        &format!("/projects/{}/tasks", w.project),
        Some(&viewer),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = task(&w, &viewer, json!({ "title": "nope" })).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(
        &w.app,
        "GET",
        &format!("/projects/{}/tasks", w.project),
        Some(&who("stranger")),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn invites_honour_handles_limits_and_expiry(db: PgPool) {
    let w = world(db.clone()).await;
    let invites = format!("/workspaces/{}/invites", w.ws);
    let accept = |t: &Value| format!("/invites/{}/accept", t["token"].as_str().unwrap());

    let (_, gh) = call(
        &w.app,
        "POST",
        &invites,
        Some(&w.owner),
        Some(json!({ "kind": "github", "role": "member", "githubHandle": "@Luan" })),
    )
    .await;
    let (status, _) = call(&w.app, "POST", &accept(&gh), Some(&who("caio")), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = call(&w.app, "POST", &accept(&gh), Some(&who("luan")), None).await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = call(&w.app, "POST", &accept(&gh), Some(&who("luan")), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND, "a GitHub invite is used up");

    let (_, once) = call(
        &w.app,
        "POST",
        &invites,
        Some(&w.owner),
        Some(json!({ "kind": "link", "role": "viewer", "maxUses": 1 })),
    )
    .await;
    assert_eq!(once["uses"], 0);
    let (status, _) = call(&w.app, "POST", &accept(&once), Some(&who("marina")), None).await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = call(&w.app, "POST", &accept(&once), Some(&who("caio")), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (_, old) = call(
        &w.app,
        "POST",
        &invites,
        Some(&w.owner),
        Some(json!({ "kind": "link", "role": "member" })),
    )
    .await;
    sqlx::query("UPDATE invites SET expires_at = now() - interval '1 minute' WHERE id = $1::uuid")
        .bind(old["id"].as_str().unwrap())
        .execute(&db)
        .await
        .unwrap();
    let (status, body) = call(&w.app, "POST", &accept(&old), Some(&who("caio")), None).await;
    assert_eq!(status, StatusCode::GONE);
    assert_eq!(body["code"], "expired");
    let (_, pending) = call(&w.app, "GET", &invites, Some(&w.owner), None).await;
    assert!(pending.as_array().unwrap().is_empty());
}

#[sqlx::test]
async fn the_last_owner_stays(db: PgPool) {
    let w = world(db).await;
    let (_, members) = call(
        &w.app,
        "GET",
        &format!("/workspaces/{}/members", w.ws),
        Some(&w.owner),
        None,
    )
    .await;
    let me = members[0]["id"].as_str().unwrap();
    let (status, body) = call(
        &w.app,
        "PATCH",
        &format!("/memberships/{me}"),
        Some(&w.owner),
        Some(json!({ "role": "admin" })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["code"], "last_owner");
}

#[sqlx::test]
async fn tokens_show_their_secret_once_and_belong_to_their_owner(db: PgPool) {
    let w = world(db).await;
    let (_, created) = call(
        &w.app,
        "POST",
        "/me/tokens",
        Some(&w.owner),
        Some(json!({ "name": "claude", "scope": "write" })),
    )
    .await;
    let secret = created["secret"].as_str().unwrap();
    assert!(secret.starts_with("oss_"));
    let (_, list) = call(&w.app, "GET", "/me/tokens", Some(&w.owner), None).await;
    assert_eq!(list.as_array().unwrap().len(), 1);
    assert!(!list.to_string().contains(secret));
    let id = created["token"]["id"].as_str().unwrap();
    let (status, _) = call(
        &w.app,
        "DELETE",
        &format!("/me/tokens/{id}"),
        Some(&who("luan")),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _) = call(
        &w.app,
        "DELETE",
        &format!("/me/tokens/{id}"),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

#[sqlx::test]
async fn a_deleted_label_hides_and_undo_brings_back_its_tasks(db: PgPool) {
    let w = world(db).await;
    let base = format!("/workspaces/{}/labels", w.ws);
    let (_, label) = call(
        &w.app,
        "POST",
        &base,
        Some(&w.owner),
        Some(json!({ "name": "Bug", "color": "red" })),
    )
    .await;
    let label_id = label["id"].as_str().unwrap().to_owned();
    let (_, created) = task(
        &w,
        &w.owner,
        json!({ "title": "Crash", "labelIds": [label_id] }),
    )
    .await;
    let task_path = format!("/tasks/{}", created["id"].as_str().unwrap());
    let path = format!("/labels/{label_id}");

    let (status, _) = call(&w.app, "DELETE", &path, Some(&w.owner), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    // a second delete, from another tab, changes nothing
    let (status, _) = call(&w.app, "DELETE", &path, Some(&w.owner), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = call(&w.app, "GET", &base, Some(&w.owner), None).await;
    assert_eq!(list, json!([]));
    let (_, card) = call(&w.app, "GET", &task_path, Some(&w.owner), None).await;
    assert_eq!(card["labelIds"], json!([]));
    let (status, _) = call(
        &w.app,
        "PATCH",
        &path,
        Some(&w.owner),
        Some(json!({ "name": "x" })),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // an edit to the task's labels meanwhile keeps the hidden link
    let (status, _) = call(
        &w.app,
        "PATCH",
        &task_path,
        Some(&w.owner),
        Some(json!({ "labelIds": [] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, restored) = call(
        &w.app,
        "POST",
        &format!("{path}/restore"),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{restored}");
    assert_eq!(restored["name"], "Bug");
    let (_, card) = call(&w.app, "GET", &task_path, Some(&w.owner), None).await;
    assert_eq!(card["labelIds"], json!([label_id]));

    let viewer = join(&w, "lu", "viewer").await;
    let (status, _) = call(&w.app, "DELETE", &path, Some(&viewer), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // a deleted label cannot be put on a task, where it would hide until Undo
    call(&w.app, "DELETE", &path, Some(&w.owner), None).await;
    let (status, _) = task(
        &w,
        &w.owner,
        json!({ "title": "x", "labelIds": [label_id] }),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[sqlx::test]
async fn label_usage_counts_live_tasks_and_lists_them(db: PgPool) {
    let w = world(db).await;
    let base = format!("/workspaces/{}/labels", w.ws);
    let (_, bug) = call(
        &w.app,
        "POST",
        &base,
        Some(&w.owner),
        Some(json!({ "name": "Bug", "color": "red" })),
    )
    .await;
    let bug = bug["id"].as_str().unwrap().to_owned();
    for title in ["Crash", "Freeze"] {
        task(&w, &w.owner, json!({ "title": title, "labelIds": [bug] })).await;
    }
    let (_, gone) = task(&w, &w.owner, json!({ "title": "Old", "labelIds": [bug] })).await;
    let gone = gone["id"].as_str().unwrap();
    call(
        &w.app,
        "DELETE",
        &format!("/tasks/{gone}"),
        Some(&w.owner),
        None,
    )
    .await;

    let viewer = join(&w, "lu", "viewer").await;
    let (status, usage) = call(&w.app, "GET", &format!("{base}/usage"), Some(&viewer), None).await;
    assert_eq!(status, StatusCode::OK, "{usage}");
    assert_eq!(usage, json!({ bug.clone(): 2 }));

    let (status, tasks) = call(
        &w.app,
        "GET",
        &format!("/labels/{bug}/tasks"),
        Some(&viewer),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{tasks}");
    let titles: Vec<&str> = tasks
        .as_array()
        .unwrap()
        .iter()
        .map(|t| t["title"].as_str().unwrap())
        .collect();
    assert_eq!(titles.len(), 2);
    assert!(!titles.contains(&"Old"));

    let stranger = who("nobody");
    let (status, _) = call(
        &w.app,
        "GET",
        &format!("/labels/{bug}/tasks"),
        Some(&stranger),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn attachments_are_images_members_can_see(db: PgPool) {
    let w = world(db).await;
    let (_, created) = task(&w, &w.owner, json!({ "title": "Layout breaks" })).await;
    let task_id = created["id"].as_str().unwrap().to_owned();
    let base = format!("/tasks/{task_id}/attachments");
    let png = b"\x89PNG\r\n\x1a\nnot really pixels".to_vec();

    let (status, _, body) = call_raw(
        &w.app,
        "POST",
        &format!("{base}?name=print.png"),
        &w.owner,
        png.clone(),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let meta: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(meta["contentType"], "image/png");
    assert_eq!(meta["name"], "print.png");
    let id = meta["id"].as_str().unwrap().to_owned();

    let (_, detail) = call(
        &w.app,
        "GET",
        &format!("/tasks/{task_id}"),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(detail["attachments"][0]["id"], id.as_str());

    let viewer = join(&w, "lu", "viewer").await;
    let file = format!("/attachments/{id}");
    let (status, kind, bytes) = call_raw(&w.app, "GET", &file, &viewer, vec![]).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(kind.as_deref(), Some("image/png"));
    assert_eq!(bytes, png);

    // the type comes from the bytes: an SVG named .png is still refused
    let (status, _, _) = call_raw(
        &w.app,
        "POST",
        &format!("{base}?name=x.png"),
        &w.owner,
        b"<svg xmlns=\"http://www.w3.org/2000/svg\"/>".to_vec(),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    let mut big = png.clone();
    big.resize(5 * 1024 * 1024 + 1, 0);
    let (status, _, _) = call_raw(&w.app, "POST", &base, &w.owner, big).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);

    let (status, _, _) = call_raw(&w.app, "POST", &base, &viewer, png.clone()).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    // refused before the body is read: a viewer cannot make the API take in 5 MB
    let mut huge = png.clone();
    huge.resize(6 * 1024 * 1024, 0);
    let (status, _, _) = call_raw(&w.app, "POST", &base, &viewer, huge).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _, _) = call_raw(&w.app, "DELETE", &file, &viewer, vec![]).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let stranger = token_for("u_nobody", "nobody");
    let (status, _, _) = call_raw(&w.app, "GET", &file, &stranger, vec![]).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _, _) = call_raw(&w.app, "DELETE", &file, &w.owner, vec![]).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _, _) = call_raw(&w.app, "GET", &file, &w.owner, vec![]).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // twenty per task, then the API says no
    for _ in 0..20 {
        let (status, _, _) = call_raw(&w.app, "POST", &base, &w.owner, png.clone()).await;
        assert_eq!(status, StatusCode::OK);
    }
    let (status, _, _) = call_raw(&w.app, "POST", &base, &w.owner, png.clone()).await;
    assert_eq!(status, StatusCode::CONFLICT);
}
