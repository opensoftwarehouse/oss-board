//! Column encryption for private fields (ADR 0019). AES-256-GCM, a fresh
//! random nonce per value, and the key id inside the ciphertext so old rows
//! still decrypt after the active key rotates.

use aes_gcm::{
    Aes256Gcm, Nonce,
    aead::{Aead, Generate, KeyInit, Payload},
};
use base64::{Engine, engine::general_purpose::STANDARD};

const NONCE_LEN: usize = 12;

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum CryptoError {
    #[error("DATA_KEYS is empty")]
    NoKeys,
    // the entry's position, never its text: a malformed entry may be a bare key
    #[error("DATA_KEYS entry #{0} is not `id:base64-of-32-bytes`")]
    BadKey(usize),
    #[error("DATA_KEYS has key id {0:?} twice")]
    DuplicateKey(String),
    #[error("ciphertext is malformed, was made with an unknown key, or was tampered with")]
    Undecryptable,
}

/// Every key this server can decrypt with. The first one encrypts.
pub struct Keyring {
    keys: Vec<(String, Aes256Gcm)>,
}

impl std::fmt::Debug for Keyring {
    // never print key material, not even by accident in a log line
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let ids: Vec<&str> = self.keys.iter().map(|(id, _)| id.as_str()).collect();
        f.debug_struct("Keyring").field("ids", &ids).finish()
    }
}

impl Keyring {
    /// Parses `DATA_KEYS`: comma-separated `id:base64` entries, active key first.
    /// Rotating means prepending a new key and keeping the old ones until
    /// every row encrypted with them has been rewritten.
    pub fn parse(spec: &str) -> Result<Self, CryptoError> {
        let mut keys: Vec<(String, Aes256Gcm)> = Vec::new();
        let entries = spec.split(',').map(str::trim).filter(|e| !e.is_empty());
        for (n, entry) in entries.enumerate() {
            let bad = || CryptoError::BadKey(n + 1);
            let (id, b64) = entry.split_once(':').ok_or_else(bad)?;
            // the id is stored in every ciphertext behind a one-byte length
            if id.is_empty() || id.len() > u8::MAX as usize {
                return Err(bad());
            }
            let raw = STANDARD.decode(b64).map_err(|_| bad())?;
            let cipher = Aes256Gcm::new_from_slice(&raw).map_err(|_| bad())?;
            if keys.iter().any(|(k, _)| k == id) {
                return Err(CryptoError::DuplicateKey(id.to_owned()));
            }
            keys.push((id.to_owned(), cipher));
        }
        if keys.is_empty() {
            return Err(CryptoError::NoKeys);
        }
        Ok(Self { keys })
    }

    /// `aad` binds the value to where it lives (e.g. `tasks.description:<id>`),
    /// so a ciphertext copied into another row or column fails to decrypt.
    pub fn encrypt(&self, plaintext: &[u8], aad: &[u8]) -> Vec<u8> {
        let (id, cipher) = &self.keys[0];
        let nonce = Nonce::generate();
        let sealed = cipher
            .encrypt(
                &nonce,
                Payload {
                    msg: plaintext,
                    aad,
                },
            )
            .expect("AES-GCM encryption only fails past 64 GiB per value");
        let mut out = Vec::with_capacity(1 + id.len() + NONCE_LEN + sealed.len());
        out.push(id.len() as u8);
        out.extend_from_slice(id.as_bytes());
        out.extend_from_slice(&nonce);
        out.extend_from_slice(&sealed);
        out
    }

    pub fn decrypt(&self, blob: &[u8], aad: &[u8]) -> Result<Vec<u8>, CryptoError> {
        let (&len, rest) = blob.split_first().ok_or(CryptoError::Undecryptable)?;
        let len = len as usize;
        if rest.len() < len + NONCE_LEN {
            return Err(CryptoError::Undecryptable);
        }
        let (id, rest) = rest.split_at(len);
        let (nonce, sealed) = rest.split_at(NONCE_LEN);
        let (_, cipher) = self
            .keys
            .iter()
            .find(|(k, _)| k.as_bytes() == id)
            .ok_or(CryptoError::Undecryptable)?;
        let nonce = Nonce::try_from(nonce).map_err(|_| CryptoError::Undecryptable)?;
        cipher
            .decrypt(&nonce, Payload { msg: sealed, aad })
            .map_err(|_| CryptoError::Undecryptable)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const A: &str = "a:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
    const B: &str = "b:AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=";

    #[test]
    fn round_trips() {
        let ring = Keyring::parse(A).unwrap();
        let blob = ring.encrypt(b"secret", b"tasks.description:1");
        assert_eq!(
            ring.decrypt(&blob, b"tasks.description:1").unwrap(),
            b"secret"
        );
    }

    #[test]
    fn same_value_encrypts_differently_each_time() {
        let ring = Keyring::parse(A).unwrap();
        assert_ne!(ring.encrypt(b"x", b""), ring.encrypt(b"x", b""));
    }

    #[test]
    fn rejects_a_value_moved_to_another_row() {
        let ring = Keyring::parse(A).unwrap();
        let blob = ring.encrypt(b"secret", b"tasks.description:1");
        assert_eq!(
            ring.decrypt(&blob, b"tasks.description:2"),
            Err(CryptoError::Undecryptable)
        );
    }

    #[test]
    fn rejects_tampering() {
        let ring = Keyring::parse(A).unwrap();
        let mut blob = ring.encrypt(b"secret", b"");
        *blob.last_mut().unwrap() ^= 1;
        assert_eq!(ring.decrypt(&blob, b""), Err(CryptoError::Undecryptable));
        assert_eq!(ring.decrypt(&[], b""), Err(CryptoError::Undecryptable));
        assert_eq!(
            ring.decrypt(&[200, 1, 2], b""),
            Err(CryptoError::Undecryptable)
        );
    }

    #[test]
    fn old_rows_decrypt_after_rotation() {
        let old = Keyring::parse(A).unwrap().encrypt(b"before", b"");
        let rotated = Keyring::parse(&format!("{B},{A}")).unwrap();
        assert_eq!(rotated.decrypt(&old, b"").unwrap(), b"before");
        // new writes use the new key: a ring without it cannot read them
        let new = rotated.encrypt(b"after", b"");
        assert!(Keyring::parse(A).unwrap().decrypt(&new, b"").is_err());
    }

    #[test]
    fn rejects_bad_key_specs() {
        assert_eq!(Keyring::parse(" , ").unwrap_err(), CryptoError::NoKeys);
        assert_eq!(
            Keyring::parse("a:short").unwrap_err(),
            CryptoError::BadKey(1)
        );
        // a pasted bare key must not end up in the error, which reaches the logs
        let bare = &A[2..];
        let err = Keyring::parse(&format!("{A},{bare}")).unwrap_err();
        assert_eq!(err, CryptoError::BadKey(2));
        assert!(!err.to_string().contains(bare));
        assert_eq!(
            Keyring::parse(&format!("{A},{A}")).unwrap_err(),
            CryptoError::DuplicateKey("a".into())
        );
    }

    #[test]
    fn debug_never_shows_keys() {
        let shown = format!("{:?}", Keyring::parse(A).unwrap());
        assert_eq!(shown, r#"Keyring { ids: ["a"] }"#);
    }
}
