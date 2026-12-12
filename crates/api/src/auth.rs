//! Who is calling. Two kinds of bearer:
//! - people (ADR 0018): Better Auth in the web app signs them in and issues
//!   short-lived JWTs; this API only verifies them against the web app's
//!   public keys (JWKS) and never issues them itself;
//! - scripts, bots and agents (ADR 0007): a personal access token, `oss_…`,
//!   created on the account page and stored here as a hash.

use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

use axum::{
    extract::FromRequestParts,
    http::{Method, request::Parts},
};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex, RwLock};

use crate::{
    AppState,
    access::{hash_secret, is_unique_violation},
    error::ApiError,
};

/// What `new_secret` puts in front of every access token.
const PAT_PREFIX: &str = "oss_";

pub struct AuthConfig {
    /// Better Auth's JWKS, e.g. http://127.0.0.1:3000/api/auth/jwks. Plain
    /// HTTP only: the web app runs next to this API on one host (ADR 0018);
    /// fetching over HTTPS needs a TLS feature on reqwest first.
    pub jwks_url: String,
    pub issuer: String,
    pub audience: String,
}

/// The claims the web app puts in its tokens (`definePayload` in
/// `apps/web/src/lib/auth.ts`).
#[derive(Debug, Serialize, Deserialize)]
pub struct Claims {
    /// Better Auth's user id
    pub sub: String,
    pub name: String,
    /// GitHub login, without the @
    pub handle: String,
    #[serde(default)]
    pub image: Option<String>,
}

pub struct Verifier {
    config: AuthConfig,
    http: reqwest::Client,
    keys: RwLock<HashMap<String, DecodingKey>>,
    /// last JWKS fetch, so a flood of tokens with unknown key ids cannot make
    /// this API hammer the web app
    fetched: Mutex<Option<Instant>>,
}

const REFETCH_AFTER: Duration = Duration::from_secs(30);

fn keys_unavailable() -> ApiError {
    ApiError::unavailable("Sign-in keys are not available, try again shortly")
}

impl Verifier {
    pub fn new(config: AuthConfig) -> Self {
        // reqwest brings no crypto provider of its own (Cargo.toml); an
        // error only means one is installed already. ring is deprecated for
        // lacking post-quantum key exchange, which a public key download
        // does not need, and it spares the aws-lc C build.
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
        Self {
            config,
            http: reqwest::Client::builder()
                .timeout(Duration::from_secs(3))
                // the URL was checked at startup (config.rs); a redirect
                // could take the keys to plain HTTP
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .expect("a client with a crypto provider and a timeout always builds"),
            keys: RwLock::default(),
            fetched: Mutex::default(),
        }
    }

    pub async fn verify(&self, token: &str) -> Result<Claims, ApiError> {
        let kid = decode_header(token)
            .ok()
            .and_then(|h| h.kid)
            .ok_or_else(ApiError::unauthorized)?;
        // bound first: a read guard in the match scrutinee would live through
        // the arms and deadlock against refresh()'s write lock
        let cached = self.keys.read().await.get(&kid).cloned();
        let key = match cached {
            Some(key) => key,
            // a key we have not seen: the web app may have rotated, so fetch once
            None => self.refresh(&kid).await?,
        };
        let mut validation = Validation::new(Algorithm::EdDSA);
        validation.set_issuer(&[&self.config.issuer]);
        validation.set_audience(&[&self.config.audience]);
        decode::<Claims>(token, &key, &validation)
            .map(|data| data.claims)
            .map_err(|e| {
                tracing::debug!(error = %e, "rejected token");
                ApiError::unauthorized()
            })
    }

    async fn refresh(&self, kid: &str) -> Result<DecodingKey, ApiError> {
        let mut fetched = self.fetched.lock().await;
        // another request may have fetched while this one waited for the lock
        let cached = self.keys.read().await.get(kid).cloned();
        if let Some(key) = cached {
            return Ok(key);
        }
        // 503, not 401: the web app signs people out on a 401, and a key it
        // has just rotated in, or a JWKS that failed to load, is our problem
        // to retry, not theirs. A made-up kid gets the same answer, harmlessly.
        if fetched.is_some_and(|at| at.elapsed() < REFETCH_AFTER) {
            return Err(keys_unavailable());
        }
        *fetched = Some(Instant::now());
        let set: JwkSet = match self.fetch().await {
            Ok(set) => set,
            Err(e) => {
                tracing::error!(error = %e, url = %self.config.jwks_url, "could not fetch the JWKS");
                return Err(keys_unavailable());
            }
        };
        let mut keys = HashMap::new();
        for jwk in &set.keys {
            if let (Some(id), Ok(key)) = (&jwk.common.key_id, DecodingKey::from_jwk(jwk)) {
                keys.insert(id.clone(), key);
            }
        }
        let found = keys.get(kid).cloned();
        *self.keys.write().await = keys;
        found.ok_or_else(ApiError::unauthorized)
    }

    async fn fetch(&self) -> Result<JwkSet, reqwest::Error> {
        self.http
            .get(&self.config.jwks_url)
            .send()
            .await?
            .error_for_status()?
            .json()
            .await
    }
}

/// The signed-in caller. Extracting it verifies the bearer token and keeps
/// the `users` row in step with the token's name, handle and avatar.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct CurrentUser {
    pub id: String,
    pub name: String,
    pub handle: String,
    #[serde(rename = "avatarUrl")]
    pub avatar_url: Option<String>,
    /// Signed in with an access token, so a script or an agent is acting
    /// (ADR 0007); its writes show on the board as an agent (ADR 0022).
    #[serde(skip)]
    #[sqlx(skip)]
    pub via_token: bool,
}

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, ApiError> {
        let token = parts
            .headers
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or_else(ApiError::unauthorized)?;
        authenticate(token, &parts.method, parts.uri.path(), state).await
    }
}

/// The caller behind a bearer token, for a request with this method and path.
/// The WebSocket gets its token from a message, not a header (ADR 0021).
pub async fn authenticate(
    token: &str,
    method: &Method,
    path: &str,
    state: &AppState,
) -> Result<CurrentUser, ApiError> {
    if token.starts_with(PAT_PREFIX) {
        return from_access_token(token, method, path, state).await;
    }
    let claims = state.auth.verify(token).await?;
    // the handle this request ends up with: GitHub's, or the placeholder
    let mut handle = claims.handle.clone();
    let user = match upsert_user(&claims, &handle, state).await {
        // GitHub handles move: someone renamed, and this user took the old
        // login while a row here still holds it. The newcomer wins and the
        // old row gets a placeholder; `~` is not allowed in a GitHub login,
        // so it matches no invite. A row that already lost the handle never
        // takes it back: its token still says the old login until its owner
        // signs in again (which refreshes it), and the two rows would swap
        // the handle on every request.
        Err(e) if is_unique_violation(&e) => {
            let (lost,): (bool,) = sqlx::query_as(
                "SELECT coalesce((SELECT handle LIKE '~%' FROM users WHERE id = $1), false)",
            )
            .bind(&claims.sub)
            .fetch_one(&state.db)
            .await?;
            if lost {
                handle = format!("~{}", claims.sub);
                upsert_user(&claims, &handle, state).await?
            } else {
                sqlx::query(
                    "UPDATE users SET handle = '~' || id, updated_at = now()
                     WHERE lower(handle) = lower($1) AND id <> $2",
                )
                .bind(&claims.handle)
                .bind(&claims.sub)
                .execute(&state.db)
                .await?;
                upsert_user(&claims, &handle, state).await?
            }
        }
        other => other?,
    };
    Ok(user.unwrap_or(CurrentUser {
        id: claims.sub,
        name: claims.name,
        // never the token's handle after a conflict: invites match on it
        handle,
        avatar_url: claims.image,
        via_token: false,
    }))
}

/// Keeps the `users` row in step with the token. Writes only when something
/// changed, so a steady user costs one read; None means nothing changed.
async fn upsert_user(
    claims: &Claims,
    handle: &str,
    state: &AppState,
) -> Result<Option<CurrentUser>, sqlx::Error> {
    sqlx::query_as::<_, CurrentUser>(
        "INSERT INTO users (id, name, handle, avatar_url) VALUES ($1, $2, $3, $4)
             ON CONFLICT (id) DO UPDATE
               SET name = EXCLUDED.name, handle = EXCLUDED.handle,
                   avatar_url = EXCLUDED.avatar_url, updated_at = now()
               WHERE (users.name, users.handle, users.avatar_url)
                     IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.handle, EXCLUDED.avatar_url)
             RETURNING id, name, handle, avatar_url",
    )
    .bind(&claims.sub)
    .bind(&claims.name)
    .bind(handle)
    .bind(&claims.image)
    .fetch_optional(&state.db)
    .await
}

/// The owner of a live access token, within what its scope allows.
async fn from_access_token(
    secret: &str,
    method: &Method,
    path: &str,
    state: &AppState,
) -> Result<CurrentUser, ApiError> {
    // Stamps last_used_at in the same round trip as the lookup, at most once a
    // minute: one MCP tool call authenticates several in-process requests, and
    // a write per request queued them all on this row's lock. A revoked token
    // is a deleted row, and an expired one fails the WHERE: both read as unknown.
    let row: Option<(String, String, String, Option<String>, String)> = sqlx::query_as(
        "WITH live AS (
           SELECT id, user_id, scope, last_used_at FROM access_tokens
            WHERE token_hash = $1 AND (expires_at IS NULL OR expires_at > now())
         ), stamp AS (
           UPDATE access_tokens SET last_used_at = now()
            WHERE id IN (SELECT id FROM live
                          WHERE last_used_at IS NULL
                             OR last_used_at < now() - interval '1 minute')
         )
         SELECT u.id, u.name, u.handle, u.avatar_url, live.scope
           FROM live JOIN users u ON u.id = live.user_id",
    )
    .bind(hash_secret(secret))
    .fetch_optional(&state.db)
    .await?;
    let (id, name, handle, avatar_url, scope) = row.ok_or_else(ApiError::unauthorized)?;
    // Tokens never manage tokens: a leaked one must not mint a longer-lived
    // copy of itself or read what else exists. That stays with a signed-in person.
    if path.starts_with("/me/tokens") {
        return Err(ApiError::forbidden(
            "Access tokens are managed from the account page",
        ));
    }
    let reads = matches!(*method, Method::GET | Method::HEAD);
    if scope == "read" && !reads {
        return Err(ApiError::forbidden("This token can only read"));
    }
    Ok(CurrentUser {
        id,
        name,
        handle,
        avatar_url,
        via_token: true,
    })
}
