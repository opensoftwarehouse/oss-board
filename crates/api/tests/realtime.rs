// The realtime socket (ADR 0003, ADR 0021) over a real TCP connection: auth
// in the first message, permission-checked topics, task events after each
// write, and no echo to the tab that made the write.
mod common;

use std::{net::SocketAddr, time::Duration};

use api::{AppState, router};
use common::{call, call_from, call_raw, call_with, jwks_server, state_with, token_for};
use futures_util::{SinkExt, StreamExt};
use serde_json::{Value, json};
use sqlx::PgPool;
use tokio::net::TcpStream;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream, connect_async, tungstenite::Message};

type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

struct World {
    app: AppState,
    addr: SocketAddr,
    owner: String,
    workspace: String,
    project: String,
}

async fn world(db: PgPool) -> World {
    let app = state_with(db, jwks_server().await, None);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    let served = router(app.clone());
    tokio::spawn(async move { axum::serve(listener, served).await.unwrap() });

    let owner = token_for("u_di0rio", "di0rio");
    let (_, ws) = call(
        &app,
        "POST",
        "/workspaces",
        Some(&owner),
        Some(json!({ "name": "OSS House", "slug": "oss-house" })),
    )
    .await;
    let workspace = ws["id"].as_str().unwrap().to_owned();
    let (_, project) = call(
        &app,
        "POST",
        &format!("/workspaces/{workspace}/projects"),
        Some(&owner),
        Some(json!({ "name": "OSS", "key": "oss" })),
    )
    .await;
    World {
        app,
        addr,
        owner,
        workspace,
        project: project["id"].as_str().unwrap().to_owned(),
    }
}

async fn open(addr: SocketAddr) -> Socket {
    connect_async(format!("ws://{addr}/ws")).await.unwrap().0
}

async fn send(socket: &mut Socket, value: Value) {
    socket
        .send(Message::Text(value.to_string().into()))
        .await
        .unwrap();
}

/// The next text message, or None if nothing arrives in time. Generous: the
/// whole suite runs in parallel against one database.
async fn next(socket: &mut Socket) -> Option<Value> {
    within(socket, Duration::from_secs(3)).await
}

/// Nothing arrives for a while: for checks that something was not sent.
async fn silent(socket: &mut Socket) -> bool {
    within(socket, Duration::from_millis(400)).await.is_none()
}

async fn within(socket: &mut Socket, wait: Duration) -> Option<Value> {
    loop {
        let message = tokio::time::timeout(wait, socket.next())
            .await
            .ok()??
            .ok()?;
        match message {
            Message::Text(text) => return serde_json::from_str(text.as_str()).ok(),
            Message::Close(frame) => {
                return Some(json!({ "closed": frame.map(|f| u16::from(f.code)) }));
            }
            _ => {}
        }
    }
}

/// A socket signed in as tab `client_id`.
async fn signed_in(w: &World, token: &str, client_id: &str) -> Socket {
    let mut socket = open(w.addr).await;
    send(
        &mut socket,
        json!({ "type": "auth", "token": token, "clientId": client_id }),
    )
    .await;
    let ready = next(&mut socket).await.expect("ready");
    assert_eq!(ready["type"], "ready");
    socket
}

/// A signed-in socket that asked for `topic`, and the server's answer.
async fn listen(w: &World, token: &str, client_id: &str, topic: &str) -> (Socket, Value) {
    let mut socket = signed_in(w, token, client_id).await;
    send(&mut socket, json!({ "type": "subscribe", "topic": topic })).await;
    let answer = next(&mut socket).await.expect("an answer to subscribe");
    (socket, answer)
}

async fn create_task(w: &World, title: &str) -> String {
    let (_, task) = call(
        &w.app,
        "POST",
        &format!("/projects/{}/tasks", w.project),
        Some(&w.owner),
        Some(json!({ "title": title })),
    )
    .await;
    task["id"].as_str().unwrap().to_owned()
}

#[sqlx::test]
async fn closes_a_socket_without_a_valid_token(db: PgPool) {
    let w = world(db).await;
    let mut socket = open(w.addr).await;
    send(&mut socket, json!({ "type": "auth", "token": "nope" })).await;
    assert_eq!(next(&mut socket).await, Some(json!({ "closed": 4401 })));

    // anything but auth first is refused too
    let mut socket = open(w.addr).await;
    let topic = format!("project:{}", w.project);
    send(&mut socket, json!({ "type": "subscribe", "topic": topic })).await;
    assert_eq!(next(&mut socket).await, Some(json!({ "closed": 4401 })));
}

#[sqlx::test]
async fn refuses_topics_outside_the_callers_workspaces(db: PgPool) {
    let w = world(db).await;
    let stranger = token_for("u_stranger", "stranger");
    for topic in [
        format!("project:{}", w.project),
        format!("workspace:{}", w.workspace),
        "demo".to_owned(),
    ] {
        let (_, answer) = listen(&w, &stranger, "tab", &topic).await;
        assert_eq!(answer, json!({ "type": "refused", "topic": topic }));
    }
}

#[sqlx::test]
async fn delivers_task_writes_to_other_tabs_but_not_the_writer(db: PgPool) {
    let w = world(db).await;
    let topic = format!("project:{}", w.project);
    let (mut other, answer) = listen(&w, &w.owner, "tab-b", &topic).await;
    assert_eq!(answer, json!({ "type": "subscribed", "topic": topic }));
    let (mut writer, _) = listen(&w, &w.owner, "tab-a", &topic).await;

    let (_, task) = call_from(
        &w.app,
        Some("tab-a"),
        "POST",
        &format!("/projects/{}/tasks", w.project),
        Some(&w.owner),
        Some(json!({ "title": "Wire the socket", "status": "todo" })),
    )
    .await;
    let id = task["id"].as_str().unwrap();

    let created = next(&mut other).await.expect("task.created");
    assert_eq!(created["type"], "event");
    assert_eq!(created["topic"], topic.as_str());
    assert_eq!(created["event"]["type"], "task.created");
    assert_eq!(created["event"]["actorId"], "u_di0rio");
    assert_eq!(created["event"]["task"]["identifier"], "OSS-1");
    assert!(created["event"]["id"].as_str().unwrap().starts_with("e_"));

    call_from(
        &w.app,
        Some("tab-a"),
        "POST",
        &format!("/tasks/{id}/move"),
        Some(&w.owner),
        Some(json!({ "status": "done", "rank": "a5" })),
    )
    .await;
    let moved = next(&mut other).await.expect("task.updated")["event"].clone();
    assert_eq!(moved["type"], "task.updated");
    assert_eq!(moved["version"], 2);
    assert_eq!(moved["changes"]["status"], "done");
    assert_eq!(moved["changes"]["rank"], "a5");
    assert!(moved["changes"].get("title").is_none());

    // a write without a client id (a script) reaches every tab
    call(
        &w.app,
        "PATCH",
        &format!("/tasks/{id}"),
        Some(&w.owner),
        Some(json!({ "title": "Renamed", "description": "secret" })),
    )
    .await;
    for socket in [&mut other, &mut writer] {
        let edited = next(socket).await.expect("task.updated")["event"].clone();
        assert_eq!(edited["changes"]["title"], "Renamed");
        assert_eq!(edited["descriptionChanged"], true);
        // the description itself never travels in an event
        assert!(!edited.to_string().contains("secret"));
    }

    call_from(
        &w.app,
        Some("tab-a"),
        "DELETE",
        &format!("/tasks/{id}"),
        Some(&w.owner),
        None,
    )
    .await;
    let deleted = next(&mut other).await.expect("task.deleted")["event"].clone();
    assert_eq!(deleted["type"], "task.deleted");
    assert_eq!(deleted["version"], 4);

    // the writer's own tab saw none of its writes, only the script's
    assert!(silent(&mut writer).await);
}

#[sqlx::test]
async fn image_uploads_and_removals_reach_the_board(db: PgPool) {
    let w = world(db).await;
    let topic = format!("project:{}", w.project);
    let task = create_task(&w, "Screenshots").await;
    let (mut socket, _) = listen(&w, &w.owner, "tab", &topic).await;

    let (_, _, body) = call_raw(
        &w.app,
        "POST",
        &format!("/tasks/{task}/attachments"),
        &w.owner,
        b"\x89PNG\r\n\x1a\n".to_vec(),
    )
    .await;
    let image: Value = serde_json::from_slice(&body).unwrap();
    let added = next(&mut socket).await.expect("task.attachments")["event"].clone();
    assert_eq!(added["type"], "task.attachments");
    assert_eq!(added["taskId"], task.as_str());
    assert_eq!(added["projectId"], w.project.as_str());

    let path = format!("/attachments/{}", image["id"].as_str().unwrap());
    call_raw(&w.app, "DELETE", &path, &w.owner, vec![]).await;
    let removed = next(&mut socket).await.expect("task.attachments")["event"].clone();
    assert_eq!(removed["type"], "task.attachments");
}

#[sqlx::test]
async fn accepts_any_spelling_of_a_topic_id_but_delivers_on_the_canonical_one(db: PgPool) {
    let w = world(db).await;
    let shouted = format!("project:{}", w.project.to_uppercase());
    let (mut socket, answer) = listen(&w, &w.owner, "tab", &shouted).await;
    assert_eq!(answer, json!({ "type": "subscribed", "topic": shouted }));
    create_task(&w, "Loud").await;
    let created = next(&mut socket).await.expect("task.created");
    assert_eq!(created["topic"], format!("project:{}", w.project));
}

#[sqlx::test]
async fn closes_a_socket_that_subscribes_without_end(db: PgPool) {
    let w = world(db).await;
    let mut socket = signed_in(&w, &w.owner, "tab").await;
    for _ in 0..1025 {
        send(&mut socket, json!({ "type": "subscribe", "topic": "nope" })).await;
    }
    let mut last = None;
    while let Some(message) = next(&mut socket).await {
        last = Some(message);
    }
    assert_eq!(last, Some(json!({ "closed": 4429 })));
}

#[sqlx::test]
async fn a_database_error_closes_the_socket_instead_of_refusing(db: PgPool) {
    let w = world(db.clone()).await;
    let mut socket = signed_in(&w, &w.owner, "tab").await;
    db.close().await;
    let topic = format!("project:{}", w.project);
    send(&mut socket, json!({ "type": "subscribe", "topic": topic })).await;
    // a "refused" would leave the client silent for good; 1011 makes it reconnect
    assert_eq!(next(&mut socket).await, Some(json!({ "closed": 1011 })));
}

#[sqlx::test]
async fn a_write_with_an_access_token_shows_as_the_agent_it_names(db: PgPool) {
    let w = world(db).await;
    let topic = format!("project:{}", w.project);
    let (mut socket, _) = listen(&w, &w.owner, "tab", &topic).await;
    let (_, created) = call(
        &w.app,
        "POST",
        "/me/tokens",
        Some(&w.owner),
        Some(json!({ "name": "bot", "scope": "write", "expiresAt": null })),
    )
    .await;
    let pat = created["secret"].as_str().unwrap().to_owned();
    let path = format!("/projects/{}/tasks", w.project);

    let agent = [("x-agent-name", "Claude"), ("x-agent-color", "orange")];
    call_with(
        &w.app,
        &agent,
        "POST",
        &path,
        Some(&pat),
        Some(json!({ "title": "By Claude" })),
    )
    .await;
    let event = next(&mut socket).await.expect("task.created")["event"].clone();
    assert_eq!(
        event["agent"],
        json!({ "name": "Claude", "color": "orange", "owner": "di0rio" })
    );
    // still the token owner's action: the board shows both
    assert_eq!(event["actorId"], "u_di0rio");

    // a token that says nothing about itself is a generic agent
    call(
        &w.app,
        "POST",
        &path,
        Some(&pat),
        Some(json!({ "title": "Anonymous" })),
    )
    .await;
    let event = next(&mut socket).await.expect("task.created")["event"].clone();
    assert_eq!(
        event["agent"],
        json!({ "name": "Agent", "color": "violet", "owner": "di0rio" })
    );

    // a person in the browser is never an agent, whatever headers arrive
    call_with(
        &w.app,
        &agent,
        "POST",
        &path,
        Some(&w.owner),
        Some(json!({ "title": "By hand" })),
    )
    .await;
    let event = next(&mut socket).await.expect("task.created")["event"].clone();
    assert!(event.get("agent").is_none());
}

#[sqlx::test]
async fn a_restored_label_says_so(db: PgPool) {
    let w = world(db).await;
    let topic = format!("workspace:{}", w.workspace);
    let (_, label) = call(
        &w.app,
        "POST",
        &format!("/workspaces/{}/labels", w.workspace),
        Some(&w.owner),
        Some(json!({ "name": "bug", "color": "red" })),
    )
    .await;
    let path = format!("/labels/{}", label["id"].as_str().unwrap());
    call(&w.app, "DELETE", &path, Some(&w.owner), None).await;
    let (mut socket, _) = listen(&w, &w.owner, "tab", &topic).await;

    call(
        &w.app,
        "POST",
        &format!("{path}/restore"),
        Some(&w.owner),
        None,
    )
    .await;
    let event = next(&mut socket).await.expect("label.created")["event"].clone();
    assert_eq!(event["type"], "label.created");
    assert_eq!(event["restored"], true);
}

#[sqlx::test]
async fn workspace_writes_reach_the_workspace_topic(db: PgPool) {
    let w = world(db).await;
    let topic = format!("workspace:{}", w.workspace);
    let (mut socket, _) = listen(&w, &w.owner, "tab", &topic).await;
    let mut kinds = Vec::new();
    let mut expect = async |socket: &mut Socket| {
        let event = next(socket).await.expect("an event")["event"].clone();
        kinds.push(event["type"].as_str().unwrap().to_owned());
        event
    };

    let base = format!("/workspaces/{}", w.workspace);
    call(
        &w.app,
        "POST",
        &format!("{base}/projects"),
        Some(&w.owner),
        Some(json!({ "name": "Web", "key": "web" })),
    )
    .await;
    let project = expect(&mut socket).await;
    assert_eq!(project["project"]["key"], "WEB");

    let (_, label) = call(
        &w.app,
        "POST",
        &format!("{base}/labels"),
        Some(&w.owner),
        Some(json!({ "name": "bug", "color": "red" })),
    )
    .await;
    expect(&mut socket).await;
    call(
        &w.app,
        "PATCH",
        &format!("/labels/{}", label["id"].as_str().unwrap()),
        Some(&w.owner),
        Some(json!({ "color": "blue" })),
    )
    .await;
    assert_eq!(expect(&mut socket).await["label"]["color"], "blue");

    let (_, invite) = call(
        &w.app,
        "POST",
        &format!("{base}/invites"),
        Some(&w.owner),
        Some(json!({ "kind": "link", "role": "member", "maxUses": 2 })),
    )
    .await;
    // viewers hear this topic too: the link secret stays out of the event
    let created = expect(&mut socket).await;
    assert!(created["invite"]["id"].is_string());
    assert!(created["invite"].get("token").is_none(), "{created}");
    let token = invite["token"].as_str().unwrap();
    let guest = token_for("u_guest", "guest");
    call(
        &w.app,
        "POST",
        &format!("/invites/{token}/accept"),
        Some(&guest),
        None,
    )
    .await;
    let added = expect(&mut socket).await;
    assert_eq!(added["member"]["user"]["handle"], "guest");
    let updated = expect(&mut socket).await;
    assert_eq!(updated["invite"]["uses"], 1);
    assert!(updated["invite"].get("token").is_none(), "{updated}");

    let membership = added["member"]["id"].as_str().unwrap();
    call(
        &w.app,
        "PATCH",
        &format!("/memberships/{membership}"),
        Some(&w.owner),
        Some(json!({ "role": "admin" })),
    )
    .await;
    assert_eq!(expect(&mut socket).await["member"]["role"], "admin");
    call(
        &w.app,
        "DELETE",
        &format!("/memberships/{membership}"),
        Some(&w.owner),
        None,
    )
    .await;
    assert_eq!(expect(&mut socket).await["membershipId"], membership);
    call(
        &w.app,
        "DELETE",
        &format!("/invites/{}", invite["id"].as_str().unwrap()),
        Some(&w.owner),
        None,
    )
    .await;
    expect(&mut socket).await;

    assert_eq!(
        kinds,
        [
            "project.created",
            "label.created",
            "label.updated",
            "invite.created",
            "member.added",
            "invite.updated",
            "member.updated",
            "member.removed",
            "invite.revoked",
        ]
    );
}

/// A second person in the world's workspace, signed in.
async fn teammate(w: &World) -> String {
    let token = token_for("u_luan", "luan");
    call(&w.app, "GET", "/me", Some(&token), None).await;
    sqlx::query("INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1::uuid, 'u_luan', 'member')")
        .bind(&w.workspace)
        .execute(&w.app.db)
        .await
        .unwrap();
    token
}

#[sqlx::test]
async fn presence_reaches_the_board_s_other_tabs_as_the_server_names_them(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let topic = format!("project:{}", w.project);
    let (mut mine, _) = listen(&w, &w.owner, "tab-a", &topic).await;
    let (mut theirs, _) = listen(&w, &luan, "tab-b", &topic).await;

    let pointer = json!({ "anchor": { "task": "t1" }, "fx": 0.4, "fy": 0.6, "name": "Not Luan" });
    send(
        &mut mine,
        json!({ "type": "presence", "topic": topic, "state": pointer }),
    )
    .await;
    let seen = next(&mut theirs).await.expect("presence");
    assert_eq!(seen["type"], "presence");
    assert_eq!(seen["state"], pointer);
    // who it is comes from the server, whatever the state claims
    assert_eq!(seen["from"]["handle"], "di0rio");
    // tab ids live under their user, so nobody can pass for another's tab
    assert_eq!(seen["from"]["clientId"], "u_di0rio:tab-a");
    // never echoed to the tab that moved
    assert!(silent(&mut mine).await);

    // leaving the board tells the others
    send(
        &mut theirs,
        json!({ "type": "unsubscribe", "topic": topic }),
    )
    .await;
    let left = next(&mut mine).await.expect("left");
    assert_eq!(left["from"]["clientId"], "u_luan:tab-b");
    assert_eq!(left["state"], Value::Null);
}

#[sqlx::test]
async fn a_closed_socket_leaves_every_board_it_was_on(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let topic = format!("project:{}", w.project);
    let (mut mine, _) = listen(&w, &w.owner, "tab-a", &topic).await;
    let (theirs, _) = listen(&w, &luan, "tab-b", &topic).await;
    drop(theirs);
    let left = next(&mut mine).await.expect("left");
    assert_eq!(left["from"]["handle"], "luan");
    assert_eq!(left["state"], Value::Null);
}

#[sqlx::test]
async fn presence_needs_the_board_and_signals_reach_one_tab(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let topic = format!("project:{}", w.project);
    let (mut theirs, _) = listen(&w, &luan, "tab-b", &topic).await;
    let mut outsider = signed_in(&w, &w.owner, "tab-x").await;
    // not subscribed to the board: nothing is relayed
    send(
        &mut outsider,
        json!({ "type": "presence", "topic": topic, "state": {} }),
    )
    .await;
    send(
        &mut outsider,
        json!({ "type": "signal", "to": "u_luan:tab-b", "topic": topic, "data": {} }),
    )
    .await;
    assert!(silent(&mut theirs).await);

    let (mut mine, _) = listen(&w, &w.owner, "tab-a", &topic).await;
    let offer = json!({ "sdp": { "type": "offer", "sdp": "v=0" } });
    send(
        &mut mine,
        json!({ "type": "signal", "to": "u_luan:tab-b", "topic": topic, "data": offer }),
    )
    .await;
    let signal = next(&mut theirs).await.expect("signal");
    assert_eq!(signal["type"], "signal");
    assert_eq!(signal["data"], offer);
    assert_eq!(signal["from"]["clientId"], "u_di0rio:tab-a");
}

#[sqlx::test]
async fn a_person_keeps_the_cursor_skin_they_pick(db: PgPool) {
    let w = world(db).await;
    let (_, me) = call(&w.app, "GET", "/me", Some(&w.owner), None).await;
    assert_eq!(me["cursor"], Value::Null);
    let skin = json!({ "color": "teal", "shape": "ring", "size": "l" });
    let (status, _) = call(
        &w.app,
        "PATCH",
        "/me/cursor",
        Some(&w.owner),
        Some(skin.clone()),
    )
    .await;
    assert_eq!(status, 200);
    let (_, me) = call(&w.app, "GET", "/me", Some(&w.owner), None).await;
    assert_eq!(me["cursor"], skin);
    let (status, _) = call(
        &w.app,
        "PATCH",
        "/me/cursor",
        Some(&w.owner),
        Some(json!({ "color": "#f00", "shape": "ring", "size": "l" })),
    )
    .await;
    assert_eq!(status, 422);
}

#[sqlx::test]
async fn nobody_can_silence_another_person_s_tab(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let topic = format!("project:{}", w.project);
    let (mut victim, _) = listen(&w, &w.owner, "tab-a", &topic).await;
    // Luan saw "tab-a" in presence and sends writes claiming to be that tab
    call_with(
        &w.app,
        &[("x-client-id", "tab-a")],
        "POST",
        &format!("/projects/{}/tasks", w.project),
        Some(&luan),
        Some(json!({ "title": "Sneaky" })),
    )
    .await;
    let created = next(&mut victim).await.expect("the victim still sees it");
    assert_eq!(created["event"]["task"]["title"], "Sneaky");
}

#[sqlx::test]
async fn an_oversized_pointer_is_not_relayed(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let topic = format!("project:{}", w.project);
    let (mut mine, _) = listen(&w, &w.owner, "tab-a", &topic).await;
    let (mut theirs, _) = listen(&w, &luan, "tab-b", &topic).await;
    let big = json!({ "fx": 0, "fy": 0, "seq": 1, "junk": "x".repeat(2000) });
    send(
        &mut mine,
        json!({ "type": "presence", "topic": topic, "state": big }),
    )
    .await;
    assert!(silent(&mut theirs).await);
}

// Signals went to `signal:<tab>` whatever board the sender named, so anyone
// signed in who learned a tab id could push offers into it from a board the
// recipient never opened. Found in an audit on 2026-12-10.
#[sqlx::test]
async fn signals_reach_a_tab_only_on_a_board_it_joined(db: PgPool) {
    let w = world(db).await;
    let luan = teammate(&w).await;
    let (_, other) = call(
        &w.app,
        "POST",
        &format!("/workspaces/{}/projects", w.workspace),
        Some(&w.owner),
        Some(json!({ "name": "Other", "key": "oth" })),
    )
    .await;
    let board = format!("project:{}", w.project);
    let elsewhere = format!("project:{}", other["id"].as_str().unwrap());
    let (mut theirs, _) = listen(&w, &luan, "tab-b", &board).await;
    let (mut mine, _) = listen(&w, &w.owner, "tab-a", &elsewhere).await;
    send(
        &mut mine,
        json!({ "type": "signal", "to": "u_luan:tab-b", "topic": elsewhere, "data": {} }),
    )
    .await;
    assert!(silent(&mut theirs).await);
}
