//! Roles and the one permission guard every route goes through (ADR 0008),
//! mirroring `apps/web/src/lib/api/permissions.ts`. Also the random secrets
//! behind invite links and access tokens, stored as hashes (ADR 0019).

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::ApiError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Viewer,
    Member,
    Admin,
    Owner,
}

impl Role {
    pub fn parse(s: &str) -> Option<Self> {
        Some(match s {
            "viewer" => Role::Viewer,
            "member" => Role::Member,
            "admin" => Role::Admin,
            "owner" => Role::Owner,
            _ => return None,
        })
    }
    pub fn as_str(self) -> &'static str {
        match self {
            Role::Viewer => "viewer",
            Role::Member => "member",
            Role::Admin => "admin",
            Role::Owner => "owner",
        }
    }
    pub fn edit_tasks(self) -> bool {
        self >= Role::Member
    }
    pub fn manage_members(self) -> bool {
        self >= Role::Admin
    }
    pub fn manage_projects(self) -> bool {
        self >= Role::Admin
    }
    /// Admins assign anything up to admin; owners also assign owner.
    pub fn can_assign(self, role: Role) -> bool {
        match self {
            Role::Owner => true,
            Role::Admin => role <= Role::Admin,
            _ => false,
        }
    }
    /// Whether `self` may change or remove a member who holds `target`.
    pub fn can_change(self, target: Role) -> bool {
        self == Role::Owner || (self == Role::Admin && target != Role::Owner)
    }
}

pub async fn role_in(db: &PgPool, workspace: Uuid, user: &str) -> Result<Option<Role>, ApiError> {
    let row: Option<(String,)> =
        sqlx::query_as("SELECT role FROM memberships WHERE workspace_id = $1 AND user_id = $2")
            .bind(workspace)
            .bind(user)
            .fetch_optional(db)
            .await?;
    Ok(row.and_then(|(r,)| Role::parse(&r)))
}

/// The guard: the caller's role in `workspace` if `allowed` accepts it. A
/// non-member gets 404, so ids of other workspaces reveal nothing.
pub async fn require(
    db: &PgPool,
    workspace: Uuid,
    user: &str,
    allowed: fn(Role) -> bool,
) -> Result<Role, ApiError> {
    permit(role_in(db, workspace, user).await?, allowed)
}

/// The caller's role in a workspace, as a subquery: routes that read their
/// data anyway take the role in the same round trip. `p` is the row's
/// project; `$2` is the caller's user id.
pub const CALLER_ROLE: &str =
    "(SELECT m.role FROM memberships m WHERE m.workspace_id = p.workspace_id AND m.user_id = $2)";

/// `require`'s decision on a role already read (see `CALLER_ROLE`).
pub fn permit(role: Option<Role>, allowed: fn(Role) -> bool) -> Result<Role, ApiError> {
    let role = role.ok_or_else(|| ApiError::not_found("Workspace not found"))?;
    if !allowed(role) {
        return Err(ApiError::forbidden(format!(
            "Role {} cannot do this",
            role.as_str()
        )));
    }
    Ok(role)
}

pub fn any_member(_: Role) -> bool {
    true
}

/// A path id, or 404: a malformed id names nothing.
pub fn id(raw: &str) -> Result<Uuid, ApiError> {
    Uuid::parse_str(raw).map_err(|_| ApiError::not_found("Not found"))
}

/// A fresh secret for a link or a token: 32 random bytes, URL-safe.
pub fn new_secret(prefix: &str) -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("the OS random source is available");
    format!("{prefix}{}", URL_SAFE_NO_PAD.encode(bytes))
}

pub fn hash_secret(secret: &str) -> Vec<u8> {
    Sha256::digest(secret.as_bytes()).to_vec()
}

/// Postgres' unique-violation code, for "that name is taken" answers.
pub fn is_unique_violation(e: &sqlx::Error) -> bool {
    matches!(e, sqlx::Error::Database(db) if db.code().as_deref() == Some("23505"))
}
