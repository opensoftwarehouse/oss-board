//! Realtime fan-out (ADR 0003): routes publish an event after their write
//! commits, and every WebSocket subscribed to the event's topic receives it.
//! One process, in memory, for now; several API instances need Postgres
//! `LISTEN/NOTIFY` behind the same trait.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use axum::{
    extract::{FromRequestParts, ws::Utf8Bytes},
    http::{HeaderMap, request::Parts},
};

use crate::{AppState, auth::CurrentUser};
use serde_json::{Value, json};
use tokio::sync::broadcast;
use uuid::Uuid;

/// Events a subscriber may fall behind by before it is told to refetch.
const BUFFER: usize = 256;

/// One published event, serialized once for every socket that forwards it.
#[derive(Debug)]
pub struct Delivery {
    /// The client id of the tab that made the write, so its own socket can
    /// skip the echo: that tab already applied the write optimistically.
    pub origin: Option<String>,
    /// `{"type":"event","topic":…,"event":…}`, as the socket sends it.
    /// Reference-counted bytes: every subscriber's socket sends the same
    /// buffer instead of its own copy of the text.
    pub message: Utf8Bytes,
}

pub trait Realtime: Send + Sync {
    fn publish(&self, topic: &str, delivery: Delivery);
    fn subscribe(&self, topic: &str) -> broadcast::Receiver<Arc<Delivery>>;
}

/// One broadcast channel per topic, created on first subscribe.
#[derive(Default)]
pub struct MemoryRealtime {
    topics: Mutex<HashMap<String, broadcast::Sender<Arc<Delivery>>>>,
}

impl Realtime for MemoryRealtime {
    fn publish(&self, topic: &str, delivery: Delivery) {
        let topics = self
            .topics
            .lock()
            .expect("no code panics while holding this lock");
        if let Some(sender) = topics.get(topic) {
            // an error only means nobody listens right now
            let _ = sender.send(Arc::new(delivery));
        }
    }

    fn subscribe(&self, topic: &str) -> broadcast::Receiver<Arc<Delivery>> {
        let mut topics = self
            .topics
            .lock()
            .expect("no code panics while holding this lock");
        // drop channels nobody listens to any more, so the map tracks live topics only
        topics.retain(|_, sender| sender.receiver_count() > 0);
        topics
            .entry(topic.to_owned())
            .or_insert_with(|| broadcast::channel(BUFFER).0)
            .subscribe()
    }
}

pub fn project_topic(project: Uuid) -> String {
    format!("project:{project}")
}

pub fn workspace_topic(workspace: Uuid) -> String {
    format!("workspace:{workspace}")
}

/// Builds the event in the web app's shape (`RealtimeEvent` in
/// `apps/web/src/lib/realtime/types.ts`): the body plus `id`, `actorId` and,
/// for a write made with an access token, the agent that made it.
pub fn delivery(topic: &str, actor: &CurrentUser, origin: Origin, mut body: Value) -> Delivery {
    body["id"] = json!(format!("e_{}", Uuid::new_v4()));
    body["actorId"] = json!(actor.id);
    if actor.via_token {
        let agent = origin.agent.unwrap_or_default();
        // the owner travels with the agent, so a board that has not loaded
        // its member list still shows who the self-named agent acts for
        body["agent"] = json!({ "name": agent.name, "color": agent.color, "owner": actor.handle });
    }
    Delivery {
        origin: origin.client_id.map(|tab| scoped_tab(&actor.id, &tab)),
        message: json!({ "type": "event", "topic": topic, "event": body })
            .to_string()
            .into(),
    }
}

/// A tab id as the server uses it: under its user, so one person cannot pass
/// for another person's tab (whose id they can see in presence) to silence
/// that tab's events or receive its WebRTC signals.
pub fn scoped_tab(user: &str, tab: &str) -> String {
    format!("{user}:{tab}")
}

/// Publishes the event of a committed write to `topic` (ADR 0003). Call it
/// after the commit: a rolled-back write must never reach anyone.
pub fn announce(state: &AppState, topic: &str, actor: &CurrentUser, origin: Origin, body: Value) {
    state
        .realtime
        .publish(topic, delivery(topic, actor, origin, body));
}

/// How an agent presents itself on the board (ADR 0022). It names itself; the
/// board always shows the token owner next to it, so the name cannot pass for
/// someone else.
#[derive(Debug, Clone, PartialEq)]
pub struct Agent {
    pub name: String,
    pub color: &'static str,
}

impl Default for Agent {
    fn default() -> Self {
        Agent {
            name: "Agent".into(),
            color: "violet",
        }
    }
}

/// The label hues (`LABEL_COLORS` in apps/web/src/lib/api/types.ts): each
/// theme renders them legibly, which a free-form colour would not be.
const HUES: [&str; 9] = [
    "gray", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink",
];
const MAX_AGENT_NAME: usize = 32;

impl Agent {
    /// From `X-Agent-Name` and `X-Agent-Color`; None when neither is usable.
    /// `to_str` takes visible ASCII only, so a name cannot hide bidi
    /// overrides or zero-width characters; a non-ASCII name falls back.
    fn from_headers(headers: &HeaderMap) -> Option<Self> {
        let header = |name| headers.get(name).and_then(|v| v.to_str().ok());
        let name = header("x-agent-name").map(str::trim).filter(|n| {
            !n.is_empty() && n.chars().count() <= MAX_AGENT_NAME && !n.chars().any(char::is_control)
        });
        let color = header("x-agent-color").and_then(|c| HUES.iter().copied().find(|h| *h == c));
        if name.is_none() && color.is_none() {
            return None;
        }
        let fallback = Agent::default();
        Some(Agent {
            name: name.map_or(fallback.name, str::to_owned),
            color: color.unwrap_or(fallback.color),
        })
    }
}

/// Who a write comes from, beyond the signed-in user: the browser tab (the
/// `X-Client-Id` its writes carry, so its own socket skips the echo) and the
/// agent's self-description. Never rejects: both are optional.
#[derive(Clone)]
pub struct Origin {
    pub client_id: Option<String>,
    pub agent: Option<Agent>,
}

/// Long enough for a UUID; a longer value is ignored rather than stored per event.
const MAX_CLIENT_ID: usize = 64;

impl<S: Send + Sync> FromRequestParts<S> for Origin {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        Ok(Origin {
            client_id: parts
                .headers
                .get("x-client-id")
                .and_then(|v| v.to_str().ok())
                .filter(|v| !v.is_empty() && v.len() <= MAX_CLIENT_ID)
                .map(str::to_owned),
            agent: Agent::from_headers(&parts.headers),
        })
    }
}

#[cfg(test)]
mod agent {
    use super::*;

    fn headers(pairs: &[(&'static str, &str)]) -> HeaderMap {
        let mut h = HeaderMap::new();
        for (k, v) in pairs {
            h.insert(*k, v.parse().unwrap());
        }
        h
    }

    #[test]
    fn takes_a_name_and_a_label_hue() {
        let a = Agent::from_headers(&headers(&[
            ("x-agent-name", " Claude "),
            ("x-agent-color", "orange"),
        ]));
        assert_eq!(
            a,
            Some(Agent {
                name: "Claude".into(),
                color: "orange"
            })
        );
    }

    #[test]
    fn falls_back_on_what_it_cannot_use() {
        let a = Agent::from_headers(&headers(&[
            ("x-agent-name", "Codex"),
            ("x-agent-color", "#ff0000"),
        ]));
        assert_eq!(
            a,
            Some(Agent {
                name: "Codex".into(),
                color: "violet"
            })
        );
        let long = "x".repeat(33);
        let a = Agent::from_headers(&headers(&[
            ("x-agent-name", &long),
            ("x-agent-color", "teal"),
        ]));
        assert_eq!(
            a,
            Some(Agent {
                name: "Agent".into(),
                color: "teal"
            })
        );
        assert_eq!(Agent::from_headers(&headers(&[])), None);
    }
}

/// The contract every `Realtime` must pass, mirroring
/// `apps/web/src/lib/realtime/realtime.contract.ts`.
#[cfg(test)]
mod contract {
    use super::*;

    fn event(n: u32) -> Delivery {
        Delivery {
            origin: None,
            message: n.to_string().into(),
        }
    }

    fn drain(rx: &mut broadcast::Receiver<Arc<Delivery>>) -> Vec<String> {
        std::iter::from_fn(|| rx.try_recv().ok())
            .map(|d| d.message.to_string())
            .collect()
    }

    fn run(make: impl Fn() -> Box<dyn Realtime>) {
        // delivers to a subscriber of the topic, in publish order
        let rt = make();
        let mut rx = rt.subscribe("t");
        for n in 1..=4 {
            rt.publish("t", event(n));
        }
        assert_eq!(drain(&mut rx), ["1", "2", "3", "4"]);

        // not events of other topics
        let rt = make();
        let mut rx = rt.subscribe("t");
        rt.publish("other", event(1));
        assert!(drain(&mut rx).is_empty());

        // nothing after unsubscribe (dropping the receiver), and no panic
        let rt = make();
        let rx = rt.subscribe("t");
        drop(rx);
        rt.publish("t", event(1));
        let mut later = rt.subscribe("t");
        assert!(drain(&mut later).is_empty());

        // fans out to every subscriber of the topic
        let rt = make();
        let (mut a, mut b) = (rt.subscribe("t"), rt.subscribe("t"));
        rt.publish("t", event(1));
        assert_eq!(drain(&mut a), ["1"]);
        assert_eq!(drain(&mut b), ["1"]);
    }

    #[test]
    fn memory() {
        run(|| Box::new(MemoryRealtime::default()));
    }

    #[test]
    fn a_slow_subscriber_lags_instead_of_blocking() {
        let rt = MemoryRealtime::default();
        let mut rx = rt.subscribe("t");
        for n in 0..(BUFFER as u32 + 1) {
            rt.publish("t", event(n));
        }
        assert!(matches!(
            rx.try_recv(),
            Err(broadcast::error::TryRecvError::Lagged(_))
        ));
    }
}
