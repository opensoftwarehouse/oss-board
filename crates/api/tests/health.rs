use std::sync::Arc;

use api::{AppState, crypto::Keyring, router};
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

#[sqlx::test]
async fn health_reports_a_dead_database_without_leaking_details(db: PgPool) {
    db.close().await;
    let res = router(state(db))
        .oneshot(Request::get("/health").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::INTERNAL_SERVER_ERROR);
    let body: serde_json::Value =
        serde_json::from_slice(&res.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["code"], "internal");
    assert_eq!(body["status"], 500);
    assert_eq!(body["message"], "Something went wrong on our side");
}
