//! GET /ws: the realtime socket (ADR 0003, ADR 0021).
//!
//! Client to server, JSON text frames:
//! - `{"type":"auth","token":"…","clientId":"…"}`, first and only once;
//! - `{"type":"subscribe","topic":"project:<id>"}` and `unsubscribe`;
//! - `{"type":"pong"}`, the answer to a ping;
//! - `{"type":"presence","topic":"project:<id>","state":…}`: where this tab's
//!   pointer is, relayed to the topic's other sockets and never stored;
//!   `state: null` says it left (ADR 0023);
//! - `{"type":"signal","to":"<clientId>","topic":…,"data":…}`: a WebRTC
//!   offer, answer or candidate for one peer, so LAN peers can connect
//!   directly (ADR 0023).
//!
//! Server to client:
//! - `{"type":"ready"}` once the token is accepted;
//! - `{"type":"subscribed","topic":…}` once events of the topic flow; what
//!   the client loaded before that may be missing writes, so it refetches;
//! - `{"type":"event","topic":…,"event":…}`;
//! - `{"type":"refused","topic":…}` for a topic the caller may not read;
//! - `{"type":"resync"}` when events were dropped: refetch what is shown;
//! - `{"type":"ping"}` every 25 s; either side drops a silent connection;
//! - `{"type":"presence","topic":…,"from":{clientId,userId,name,handle,avatarUrl},"state":…}`
//!   and `{"type":"signal","from":{…},"topic":…,"data":…}`: `from` is the
//!   server's, so nobody can speak as someone else.
//!
//! The server closes every socket after `SESSION`, so the client signs in
//! again and each topic is re-checked: a revoked token or a removed member
//! stops receiving within that time (ADR 0021).

use std::{collections::HashMap, sync::Arc, time::Duration};

use axum::{
    Router,
    extract::{
        State,
        ws::{CloseFrame, Message, Utf8Bytes, WebSocket, WebSocketUpgrade},
    },
    http::Method,
    response::Response,
    routing::get,
};
use serde::Deserialize;
use serde_json::json;
use tokio::{
    sync::{broadcast::error::RecvError, mpsc},
    task::JoinHandle,
    time::{Instant, interval_at, sleep_until},
};
use uuid::Uuid;

use crate::{
    AppState,
    access::{any_member, require},
    auth::{CurrentUser, authenticate},
    error::ApiError,
    realtime::{Delivery, project_topic, scoped_tab, workspace_topic},
};

/// The whole sign-in step, token check included, must finish this soon, so
/// idle or stuck unauthenticated sockets don't pile up.
const AUTH_WITHIN: Duration = Duration::from_secs(5);
/// Clients only send small control messages.
const MAX_MESSAGE: usize = 16 * 1024;
/// A board subscribes to its workspace and each project; this is far above that.
const MAX_TOPICS: usize = 256;
/// Subscribe messages per connection, refused ones included: each costs
/// database queries. With `SESSION` this is also a rate limit.
const MAX_SUBSCRIBES: usize = 1024;
/// Outgoing messages queued for a socket; past this its topics lag and resync.
const QUEUE: usize = 256;
/// Same cap as the `X-Client-Id` header (`realtime::Origin`).
const MAX_CLIENT_ID: usize = 64;
const PING_EVERY: Duration = Duration::from_secs(25);
/// Nothing from the client for this long: the connection is dead (sleep, NAT).
const SILENT_FOR: Duration = Duration::from_secs(60);
const SESSION: Duration = Duration::from_secs(10 * 60);
/// Presence messages a socket may send per second; a pointer sends at most
/// ~30, throttled by the client. Extras are dropped.
const MAX_PRESENCE_PER_SECOND: u32 = 40;
/// Signals get their own budget: ICE candidates must not be crowded out by a
/// moving pointer, or a LAN link never forms.
const MAX_SIGNALS_PER_SECOND: u32 = 40;
/// A pointer is a few numbers and a skin; anything bigger is not one.
const MAX_POINTER_BYTES: usize = 512;
/// An SDP offer with its candidates fits easily.
const MAX_SIGNAL_BYTES: usize = 8 * 1024;
/// A scoped tab id: a user id, a colon and the tab's own id.
const MAX_PEER_ID: usize = 256;

/// Close codes. 4000–4999 belong to applications; the client reconnects
/// after any of them, with a fresh token after 4401.
const CLOSE_UNAUTHORIZED: u16 = 4401;
const CLOSE_BAD_MESSAGE: u16 = 4400;
const CLOSE_TOO_MANY: u16 = 4429;
const CLOSE_SILENT: u16 = 4408;
const CLOSE_SESSION_OVER: u16 = 4000;
const CLOSE_SERVER_ERROR: u16 = 1011;

pub fn routes() -> Router<AppState> {
    Router::new().route("/ws", get(upgrade))
}

async fn upgrade(ws: WebSocketUpgrade, State(state): State<AppState>) -> Response {
    ws.max_message_size(MAX_MESSAGE)
        .on_upgrade(move |socket| serve(socket, state))
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum ClientMessage {
    #[serde(rename_all = "camelCase")]
    Auth {
        token: String,
        client_id: Option<String>,
    },
    Subscribe {
        topic: String,
    },
    Unsubscribe {
        topic: String,
    },
    Pong,
    Presence {
        topic: String,
        state: serde_json::Value,
    },
    Signal {
        to: String,
        topic: String,
        data: serde_json::Value,
    },
}

fn parse(message: &Message) -> Option<ClientMessage> {
    match message {
        Message::Text(text) => serde_json::from_str(text.as_str()).ok(),
        _ => None,
    }
}

async fn close(mut socket: WebSocket, code: u16, reason: &'static str) {
    let frame = CloseFrame {
        code,
        reason: reason.into(),
    };
    let _ = socket.send(Message::Close(Some(frame))).await;
}

async fn send(socket: &mut WebSocket, value: serde_json::Value) -> bool {
    socket
        .send(Message::Text(value.to_string().into()))
        .await
        .is_ok()
}

/// Forwarding tasks, one per subscribed topic; aborted when the socket ends,
/// because a dropped JoinHandle would leave them running.
#[derive(Default)]
struct Forwarders(HashMap<String, JoinHandle<()>>);

impl Drop for Forwarders {
    fn drop(&mut self) {
        for task in self.0.values() {
            task.abort();
        }
    }
}

/// Reads the auth message and checks its token: the caller and its tab id.
async fn sign_in(
    socket: &mut WebSocket,
    state: &AppState,
) -> Result<(CurrentUser, Option<String>), &'static str> {
    let Some(Ok(message)) = socket.recv().await else {
        return Err("closed");
    };
    let Some(ClientMessage::Auth { token, client_id }) = parse(&message) else {
        return Err("auth first");
    };
    // read-only use, so a `read` access token may listen too
    let user = authenticate(&token, &Method::GET, "/ws", state)
        .await
        .map_err(|_| "invalid token")?;
    let client_id = client_id.filter(|id| !id.is_empty() && id.len() <= MAX_CLIENT_ID);
    Ok((user, client_id))
}

/// What a lagging forwarder does: data topics ask the client to refetch,
/// presence just carries on, since the next pointer update replaces the lost one.
#[derive(Clone, Copy)]
enum OnLag {
    Resync,
    Skip,
}

/// The broadcast channel carrying a project topic's presence.
fn presence_topic(topic: &str) -> String {
    format!("presence:{topic}")
}

/// WebRTC offers and answers for one tab on one board. Per board, so only a
/// tab that joined the board the sender names can be reached: the recipient
/// must share it, not just be signed in somewhere.
fn signal_topic(board: &str, client_id: &str) -> String {
    format!("signal:{board}:{client_id}")
}

/// Tells the other sockets this tab left each board it was on, however the
/// socket ends: closed, dropped, timed out or refused.
struct Leaver {
    state: AppState,
    from: serde_json::Value,
    client_id: Option<String>,
    boards: std::collections::HashSet<String>,
}

impl Leaver {
    fn left(&self, topic: &str) {
        let message =
            json!({ "type": "presence", "topic": topic, "from": self.from, "state": null });
        self.state.realtime.publish(
            &presence_topic(topic),
            Delivery {
                origin: self.client_id.clone(),
                message: message.to_string().into(),
            },
        );
    }
}

impl Drop for Leaver {
    fn drop(&mut self) {
        for topic in &self.boards {
            self.left(topic);
        }
    }
}

/// A fixed one-second window: cheap, and enough to stop a flood.
struct Budget {
    limit: u32,
    window: Instant,
    used: u32,
}

impl Budget {
    fn new(limit: u32) -> Self {
        Budget {
            limit,
            window: Instant::now(),
            used: 0,
        }
    }

    fn take(&mut self) -> bool {
        if self.window.elapsed() >= Duration::from_secs(1) {
            self.window = Instant::now();
            self.used = 0;
        }
        self.used += 1;
        self.used <= self.limit
    }
}

async fn serve(mut socket: WebSocket, state: AppState) {
    let (user, client_id) =
        match tokio::time::timeout(AUTH_WITHIN, sign_in(&mut socket, &state)).await {
            Ok(Ok(signed_in)) => signed_in,
            Ok(Err("closed")) => return,
            Ok(Err(reason)) => return close(socket, CLOSE_UNAUTHORIZED, reason).await,
            Err(_) => return close(socket, CLOSE_UNAUTHORIZED, "auth timeout").await,
        };
    let client_id = client_id.map(|tab| scoped_tab(&user.id, &tab));
    // the client learns the id peers address it by
    if !send(
        &mut socket,
        json!({ "type": "ready", "clientId": client_id }),
    )
    .await
    {
        return;
    }

    let (out, mut queue) = mpsc::channel::<Utf8Bytes>(QUEUE);
    let mut forwarders = Forwarders::default();
    // who this tab is, as the server knows it: what peers see on presence
    let from = json!({
        "clientId": client_id,
        "userId": user.id,
        "name": user.name,
        "handle": user.handle,
        "avatarUrl": user.avatar_url,
    });
    let mut leaver = Leaver {
        state: state.clone(),
        from: from.clone(),
        client_id: client_id.clone(),
        boards: Default::default(),
    };
    let mut pointers = Budget::new(MAX_PRESENCE_PER_SECOND);
    let mut signals = Budget::new(MAX_SIGNALS_PER_SECOND);
    let mut subscribes = 0;
    let mut ping = interval_at(Instant::now() + PING_EVERY, PING_EVERY);
    let mut heard = Instant::now();
    let session_over = sleep_until(Instant::now() + SESSION);
    tokio::pin!(session_over);
    loop {
        tokio::select! {
            incoming = socket.recv() => {
                let Some(Ok(message)) = incoming else { return };
                heard = Instant::now();
                match message {
                    Message::Close(_) => return,
                    // axum answers pings itself
                    Message::Ping(_) | Message::Pong(_) => continue,
                    _ => {}
                }
                match parse(&message) {
                    Some(ClientMessage::Pong) => {}
                    Some(ClientMessage::Subscribe { topic }) => {
                        subscribes += 1;
                        if subscribes > MAX_SUBSCRIBES {
                            return close(socket, CLOSE_TOO_MANY, "too many subscribes").await;
                        }
                        let readable = match canonical(&topic) {
                            Some(key) if forwarders.0.len() < MAX_TOPICS => {
                                match may_read(&state, &user, &key).await {
                                    Ok(true) => Some(key),
                                    Ok(false) => None,
                                    // not a "no": the client reconnects and asks again
                                    Err(_) => return close(socket, CLOSE_SERVER_ERROR, "try again").await,
                                }
                            }
                            _ => None,
                        };
                        let Some(key) = readable else {
                            if !send(&mut socket, json!({ "type": "refused", "topic": topic })).await {
                                return;
                            }
                            continue;
                        };
                        if let (true, Some(id)) = (key.starts_with("project:"), &client_id) {
                            forwarders.0.entry(presence_topic(&key)).or_insert_with_key(|p| {
                                forward(&state, p, client_id.clone(), out.clone(), OnLag::Skip)
                            });
                            // WebRTC offers and answers addressed to this tab on this board
                            forwarders.0.entry(signal_topic(&key, id)).or_insert_with_key(|t| {
                                forward(&state, t, None, out.clone(), OnLag::Skip)
                            });
                            leaver.boards.insert(key.clone());
                        }
                        forwarders
                            .0
                            .entry(key)
                            .or_insert_with_key(|key| forward(&state, key, client_id.clone(), out.clone(), OnLag::Resync));
                        // the forwarder listens from here on, so a refetch now misses nothing
                        if !send(&mut socket, json!({ "type": "subscribed", "topic": topic })).await {
                            return;
                        }
                    }
                    Some(ClientMessage::Unsubscribe { topic }) => {
                        let Some(key) = canonical(&topic) else { continue };
                        let signals = client_id.as_deref().map(|id| signal_topic(&key, id));
                        for k in [Some(presence_topic(&key)), Some(key.clone()), signals].into_iter().flatten() {
                            if let Some(task) = forwarders.0.remove(&k) {
                                task.abort();
                            }
                        }
                        if leaver.boards.remove(&key) {
                            leaver.left(&key);
                        }
                    }
                    Some(ClientMessage::Presence { topic, state: pointer }) => {
                        // only on a board this socket was let into, and never stored
                        let Some(key) = canonical(&topic).filter(|k| leaver.boards.contains(k)) else { continue };
                        if pointer.to_string().len() > MAX_POINTER_BYTES || !pointers.take() {
                            continue;
                        }
                        let message = json!({ "type": "presence", "topic": key, "from": from, "state": pointer });
                        state.realtime.publish(
                            &presence_topic(&key),
                            Delivery { origin: client_id.clone(), message: message.to_string().into() },
                        );
                    }
                    Some(ClientMessage::Signal { to, topic, data }) => {
                        // a peer is found through presence on a shared board: the sender
                        // must be on it, and only a recipient on it listens to its topic
                        let Some(key) = canonical(&topic).filter(|k| leaver.boards.contains(k)) else { continue };
                        let fits = data.to_string().len() <= MAX_SIGNAL_BYTES;
                        if to.is_empty() || to.len() > MAX_PEER_ID || !fits || !signals.take() {
                            continue;
                        }
                        let message = json!({ "type": "signal", "topic": key, "from": from, "data": data });
                        state.realtime.publish(
                            &signal_topic(&key, &to),
                            Delivery { origin: None, message: message.to_string().into() },
                        );
                    }
                    // a second auth or garbage: the client is not ours or is broken
                    _ => return close(socket, CLOSE_BAD_MESSAGE, "unexpected message").await,
                }
            }
            Some(text) = queue.recv() => {
                if socket.send(Message::Text(text)).await.is_err() {
                    return;
                }
            }
            _ = ping.tick() => {
                if heard.elapsed() > SILENT_FOR {
                    return close(socket, CLOSE_SILENT, "no pong").await;
                }
                if !send(&mut socket, json!({ "type": "ping" })).await {
                    return;
                }
            }
            () = &mut session_over => {
                return close(socket, CLOSE_SESSION_OVER, "sign in again").await;
            }
        }
    }
}

/// Copies a topic's events into the socket's queue, minus the caller's own echo.
fn forward(
    state: &AppState,
    topic: &str,
    client_id: Option<String>,
    out: mpsc::Sender<Utf8Bytes>,
    on_lag: OnLag,
) -> JoinHandle<()> {
    let mut events = state.realtime.subscribe(topic);
    tokio::spawn(async move {
        loop {
            let text = match events.recv().await {
                Ok(delivery) if echo(&delivery, client_id.as_deref()) => continue,
                Ok(delivery) => delivery.message.clone(),
                Err(RecvError::Lagged(_)) => match on_lag {
                    // the client missed events; only a refetch can repair its view
                    OnLag::Resync => Utf8Bytes::from_static(r#"{"type":"resync"}"#),
                    OnLag::Skip => continue,
                },
                Err(RecvError::Closed) => return,
            };
            if out.send(text).await.is_err() {
                return;
            }
        }
    })
}

fn echo(delivery: &Arc<Delivery>, client_id: Option<&str>) -> bool {
    client_id.is_some() && delivery.origin.as_deref() == client_id
}

/// The one spelling of a topic that routes publish to, or None if it names
/// nothing. `Uuid::parse_str` also takes uppercase or unhyphenated ids, which
/// would subscribe to a channel nobody publishes on.
fn canonical(topic: &str) -> Option<String> {
    match topic.split_once(':')? {
        ("workspace", id) => Uuid::parse_str(id).ok().map(workspace_topic),
        ("project", id) => Uuid::parse_str(id).ok().map(project_topic),
        _ => None,
    }
}

/// Same rule as REST reads: any member of the topic's workspace. Ids of other
/// workspaces and missing ones are a plain "no"; a database error is not.
async fn may_read(state: &AppState, user: &CurrentUser, topic: &str) -> Result<bool, ApiError> {
    let workspace = match topic.split_once(':') {
        Some(("workspace", id)) => Uuid::parse_str(id).ok(),
        Some(("project", id)) => match Uuid::parse_str(id) {
            Ok(project) => {
                sqlx::query_as::<_, (Uuid,)>("SELECT workspace_id FROM projects WHERE id = $1")
                    .bind(project)
                    .fetch_optional(&state.db)
                    .await?
                    .map(|(ws,)| ws)
            }
            Err(_) => None,
        },
        _ => None,
    };
    let Some(ws) = workspace else {
        return Ok(false);
    };
    match require(&state.db, ws, &user.id, any_member).await {
        Ok(_) => Ok(true),
        Err(e @ ApiError::Db(_)) => Err(e),
        Err(_) => Ok(false),
    }
}
