use std::{
    env,
    net::{IpAddr, SocketAddr},
};

use crate::{
    auth::AuthConfig,
    crypto::{CryptoError, Keyring},
};

/// What to tell whoever starts the server about a `.env` that failed to load;
/// None when there is no file. A bad line stops the load midway, so say so
/// instead of "X is not set" later, but never echo the line: it may be a
/// pasted key.
pub fn env_file_problem(e: &dotenvy::Error) -> Option<String> {
    match e {
        dotenvy::Error::LineParse(_, at) => Some(format!(
            "a line is not NAME=value (stopped at character {at})"
        )),
        e if e.not_found() => None,
        e => Some(e.to_string()),
    }
}

// no Debug: database_url carries the password
pub struct Config {
    pub addr: SocketAddr,
    pub database_url: String,
    pub keys: Keyring,
    pub auth: AuthConfig,
    /// GitHub handles allowed to create workspaces (ADR 0008); None lets anyone
    pub signup_allowlist: Option<Vec<String>>,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("{0} is not set")]
    Missing(&'static str),
    #[error("API_ADDR {0:?} is not a socket address like 127.0.0.1:3001")]
    BadAddr(String),
    #[error(transparent)]
    Keys(#[from] CryptoError),
    #[error(
        "AUTH_JWKS_URL must be https, or http only to localhost, a private address \
         or an internal host name without dots (like web)"
    )]
    InsecureJwks,
}

/// The JWKS decides whose tokens are valid, so whoever can change it in
/// transit can sign in as anyone. Plain HTTP is only fine when it never
/// leaves the machine or the private network.
fn check_jwks_url(raw: &str) -> Result<(), ConfigError> {
    let url = reqwest::Url::parse(raw).map_err(|_| ConfigError::InsecureJwks)?;
    let host = url.host_str().unwrap_or("").trim_matches(['[', ']']);
    let internal = match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => ip.is_loopback() || ip.is_private(),
        Ok(IpAddr::V6(ip)) => ip.is_loopback() || ip.is_unique_local(),
        Err(_) => host == "localhost" || (!host.is_empty() && !host.contains('.')),
    };
    match url.scheme() {
        "https" => Ok(()),
        "http" if internal => Ok(()),
        _ => Err(ConfigError::InsecureJwks),
    }
}

impl Config {
    /// Reads the environment once at startup and fails loudly, so a missing
    /// secret stops the deploy instead of surfacing on the first request.
    pub fn from_env() -> Result<Self, ConfigError> {
        let need = |name: &'static str| env::var(name).map_err(|_| ConfigError::Missing(name));
        let addr = env::var("API_ADDR").unwrap_or_else(|_| "127.0.0.1:3001".into());
        let jwks_url = need("AUTH_JWKS_URL")?;
        check_jwks_url(&jwks_url)?;
        Ok(Self {
            addr: addr.parse().map_err(|_| ConfigError::BadAddr(addr))?,
            database_url: need("DATABASE_URL")?,
            keys: Keyring::parse(&need("DATA_KEYS")?)?,
            auth: AuthConfig {
                jwks_url,
                issuer: need("AUTH_ISSUER")?,
                audience: need("AUTH_AUDIENCE")?,
            },
            signup_allowlist: env::var("SIGNUP_ALLOWLIST")
                .ok()
                .filter(|v| !v.trim().is_empty())
                .map(|v| {
                    v.split(',')
                        .map(|h| h.trim().trim_start_matches('@').to_lowercase())
                        .filter(|h| !h.is_empty())
                        .collect()
                }),
        })
    }
}

#[cfg(test)]
mod env_file_tests {
    use super::env_file_problem;

    // Regression (e82af87, no test until 2026-12-10): a malformed .env line
    // was echoed to the terminal, and such a line is often a pasted key.
    #[test]
    fn a_bad_line_is_reported_without_its_text() {
        let line = "DATA_KEYS dev:c2VjcmV0LWtleQ==".to_owned();
        let problem = env_file_problem(&dotenvy::Error::LineParse(line, 9)).unwrap();
        assert!(!problem.contains("c2VjcmV0"), "{problem}");
        assert!(problem.contains("character 9"));
    }
}

#[cfg(test)]
mod jwks_url_tests {
    use super::check_jwks_url;

    // Audit 2026-12-12: any http JWKS URL was accepted, so a web app and API
    // on different hosts would fetch the signing keys in the clear.
    #[test]
    fn plain_http_is_refused_off_the_private_network() {
        for bad in [
            "http://app.example.com/api/auth/jwks",
            "http://203.0.113.7/api/auth/jwks",
            "ftp://127.0.0.1/jwks",
            "not a url",
        ] {
            assert!(check_jwks_url(bad).is_err(), "{bad}");
        }
        for ok in [
            "https://app.example.com/api/auth/jwks",
            "http://127.0.0.1:3000/api/auth/jwks",
            "http://localhost:3000/api/auth/jwks",
            "http://[::1]:3000/jwks",
            "http://10.0.0.5:3000/jwks",
            "http://web:3000/api/auth/jwks",
        ] {
            assert!(check_jwks_url(ok).is_ok(), "{ok}");
        }
    }
}
