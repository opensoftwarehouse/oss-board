//! Realtime fan-out (ADR 0003): routes publish an event after their write
//! commits, and every WebSocket subscribed to the event's topic receives it.
//! One process, in memory, for now; several API instances need Postgres
//! `LISTEN/NOTIFY` behind the same trait.

use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

use axum::{extract::FromRequestParts, http::request::Parts};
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
    pub message: String,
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
/// `apps/web/src/lib/realtime/types.ts`): the body plus `id` and `actorId`.
pub fn delivery(topic: &str, actor: &str, origin: Option<String>, mut body: Value) -> Delivery {
    body["id"] = json!(format!("e_{}", Uuid::new_v4()));
    body["actorId"] = json!(actor);
    Delivery {
        origin,
        message: json!({ "type": "event", "topic": topic, "event": body }).to_string(),
    }
}

/// The `X-Client-Id` a browser tab sends with its writes. Never rejects: a
/// script without one simply gets no echo suppression.
pub struct ClientId(pub Option<String>);

/// Long enough for a UUID; a longer value is ignored rather than stored per event.
const MAX_CLIENT_ID: usize = 64;

impl<S: Send + Sync> FromRequestParts<S> for ClientId {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Self::Rejection> {
        Ok(ClientId(
            parts
                .headers
                .get("x-client-id")
                .and_then(|v| v.to_str().ok())
                .filter(|v| !v.is_empty() && v.len() <= MAX_CLIENT_ID)
                .map(str::to_owned),
        ))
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
            message: n.to_string(),
        }
    }

    fn drain(rx: &mut broadcast::Receiver<Arc<Delivery>>) -> Vec<String> {
        std::iter::from_fn(|| rx.try_recv().ok())
            .map(|d| d.message.clone())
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
