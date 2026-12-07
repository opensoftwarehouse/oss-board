use std::{env, net::SocketAddr};

use crate::crypto::{CryptoError, Keyring};

// no Debug: database_url carries the password
pub struct Config {
    pub addr: SocketAddr,
    pub database_url: String,
    pub keys: Keyring,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("{0} is not set")]
    Missing(&'static str),
    #[error("API_ADDR {0:?} is not a socket address like 127.0.0.1:3001")]
    BadAddr(String),
    #[error(transparent)]
    Keys(#[from] CryptoError),
}

impl Config {
    /// Reads the environment once at startup and fails loudly, so a missing
    /// secret stops the deploy instead of surfacing on the first request.
    pub fn from_env() -> Result<Self, ConfigError> {
        let need = |name: &'static str| env::var(name).map_err(|_| ConfigError::Missing(name));
        let addr = env::var("API_ADDR").unwrap_or_else(|_| "127.0.0.1:3001".into());
        Ok(Self {
            addr: addr.parse().map_err(|_| ConfigError::BadAddr(addr))?,
            database_url: need("DATABASE_URL")?,
            keys: Keyring::parse(&need("DATA_KEYS")?)?,
        })
    }
}
