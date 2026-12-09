//! Shared test harness: app state, a local JWKS server and signed tokens, so
//! tests exercise the real verification path instead of a bypass.
#![allow(dead_code)]

use std::{
    net::SocketAddr,
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};

use api::{
    AppState,
    auth::{AuthConfig, Claims, Verifier},
    crypto::Keyring,
    realtime::MemoryRealtime,
    router,
};
use axum::{
    Router,
    body::Body,
    http::{Request, StatusCode},
    routing::get,
};
use http_body_util::BodyExt;
use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
use serde::Serialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;

/// A throwaway Ed25519 key (PKCS#8, base64 of the DER), used by tests only.
const TEST_KEY: &str = "MC4CAQAwBQYDK2VwBCIEINFU/V6HuFJLWD4hvDoeWKKkoTPvIITl5SPxFAJ/yDm0";
/// Its public half as a JWK `x`
const TEST_X: &str = "dk55a3zbjLI1dejGzyetVb0LG5D_q7eanEuT2faxMQg";
pub const KID: &str = "test-key";
pub const ISSUER: &str = "http://localhost:3000";

/// Serves the JWKS on a free local port, as the web app's /api/auth/jwks would.
pub async fn jwks_server() -> SocketAddr {
    let jwks = json!({ "keys": [{ "kty": "OKP", "crv": "Ed25519", "x": TEST_X, "kid": KID, "alg": "EdDSA" }] });
    let app = Router::new().route("/jwks", get(move || async move { axum::Json(jwks) }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    addr
}

pub fn state_with(db: PgPool, jwks: SocketAddr, allowlist: Option<Vec<&str>>) -> AppState {
    let keys = Keyring::parse("test:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=").unwrap();
    AppState {
        db,
        keys: Arc::new(keys),
        auth: Arc::new(Verifier::new(AuthConfig {
            jwks_url: format!("http://{jwks}/jwks"),
            issuer: ISSUER.into(),
            audience: ISSUER.into(),
        })),
        signup_allowlist: allowlist.map(|l| Arc::new(l.into_iter().map(String::from).collect())),
        realtime: Arc::new(MemoryRealtime::default()),
    }
}

/// App state whose JWKS points nowhere: for tests that never sign in.
pub fn state(db: PgPool) -> AppState {
    state_with(db, "127.0.0.1:9".parse().unwrap(), None)
}

#[derive(Serialize)]
struct Signed<'a> {
    #[serde(flatten)]
    claims: &'a Claims,
    iss: &'a str,
    aud: &'a str,
    exp: u64,
}

pub fn token_for(id: &str, handle: &str) -> String {
    sign(id, handle, 15 * 60, ISSUER)
}

pub fn sign(id: &str, handle: &str, ttl_secs: i64, issuer: &str) -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let claims = Claims {
        sub: id.into(),
        name: handle.into(),
        handle: handle.into(),
        image: None,
    };
    let mut header = Header::new(Algorithm::EdDSA);
    header.kid = Some(KID.into());
    let body = Signed {
        claims: &claims,
        iss: issuer,
        aud: ISSUER,
        exp: (now as i64 + ttl_secs) as u64,
    };
    let der = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, TEST_KEY).unwrap();
    encode(&header, &body, &EncodingKey::from_ed_der(&der)).unwrap()
}

/// Sends one request through the router and returns status and JSON body.
pub async fn call(
    state: &AppState,
    method: &str,
    path: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    call_from(state, None, method, path, token, body).await
}

/// `call`, sent as the browser tab `client_id` (the `X-Client-Id` header).
pub async fn call_from(
    state: &AppState,
    client_id: Option<&str>,
    method: &str,
    path: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let headers: Vec<(&str, &str)> = client_id
        .map(|id| ("x-client-id", id))
        .into_iter()
        .collect();
    call_with(state, &headers, method, path, token, body).await
}

/// `call` with extra request headers.
pub async fn call_with(
    state: &AppState,
    headers: &[(&str, &str)],
    method: &str,
    path: &str,
    token: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut req = Request::builder().method(method).uri(path);
    for (name, value) in headers {
        req = req.header(*name, *value);
    }
    if let Some(t) = token {
        req = req.header("authorization", format!("Bearer {t}"));
    }
    let req = match body {
        Some(b) => req
            .header("content-type", "application/json")
            .body(Body::from(b.to_string())),
        None => req.body(Body::empty()),
    }
    .unwrap();
    let res = router(state.clone()).oneshot(req).await.unwrap();
    let status = res.status();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    let json = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    (status, json)
}

/// Sends raw bytes and returns status, content type and the raw body: for
/// routes that move files, not JSON.
pub async fn call_raw(
    state: &AppState,
    method: &str,
    path: &str,
    token: &str,
    body: Vec<u8>,
) -> (StatusCode, Option<String>, Vec<u8>) {
    let req = Request::builder()
        .method(method)
        .uri(path)
        .header("authorization", format!("Bearer {token}"))
        .header("content-type", "application/octet-stream")
        .body(Body::from(body))
        .unwrap();
    let res = router(state.clone()).oneshot(req).await.unwrap();
    let status = res.status();
    let kind = res
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .map(str::to_owned);
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    (status, kind, bytes.to_vec())
}
