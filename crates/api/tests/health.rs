use std::{
    sync::Arc,
    time::{Duration, Instant},
};

use api::{AppState, crypto::Keyring, pool, router};
use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use http_body_util::BodyExt;
use sqlx::PgPool;
use tower::ServiceExt;

fn state(db: PgPool) -> AppState {
    let keys = Keyring::parse("test:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=").unwrap();
    AppState {
        db,
        keys: Arc::new(keys),
    }
}

#[sqlx::test]
async fn health_is_ok_when_the_database_answers(db: PgPool) {
    let res = router(state(db))
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = res.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], br#"{"status":"ok"}"#);
}

// Postgres that accepts the TCP connection and then never answers, like a
// host that is up while the database is not: the case a pool wait hides.
#[tokio::test]
async fn health_fails_fast_when_the_database_hangs() {
    let silent = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("postgres://oss:oss@{}/oss", silent.local_addr().unwrap());
    let started = Instant::now();
    let res = router(state(pool(&url).unwrap()))
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    // under the 10 s request timeout, so the answer is ours, not the timeout's
    assert!(started.elapsed() < Duration::from_secs(9));
    assert_eq!(res.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let body: serde_json::Value =
        serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["code"], "internal");
    assert_eq!(body["status"], 500);
    assert_eq!(body["message"], "Something went wrong on our side");
}
