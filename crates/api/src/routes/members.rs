//! Members, roles and invites (ADR 0008).

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{delete, get, patch, post},
};
use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::AssertSqlSafe;
use uuid::Uuid;

use crate::{
    AppState,
    access::{Role, any_member, hash_secret, id, new_secret, require},
    auth::CurrentUser,
    crypto::Keyring,
    error::ApiError,
    realtime::{Origin, announce, workspace_topic},
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/workspaces/{id}/members", get(list))
        .route("/memberships/{id}", patch(set_role).delete(remove))
        .route("/workspaces/{id}/invites", get(invites).post(invite))
        .route("/invites/{id}", delete(revoke))
        .route("/invites/{token}/accept", post(accept))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct UserView {
    id: String,
    name: String,
    handle: String,
    avatar_url: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Member {
    id: Uuid,
    workspace_id: Uuid,
    user_id: String,
    role: String,
    joined_at: DateTime<Utc>,
    user: UserView,
}

/// One row of MEMBER; flat, because memberships and users both have an id.
#[derive(sqlx::FromRow)]
struct MemberRow {
    id: Uuid,
    workspace_id: Uuid,
    user_id: String,
    role: String,
    joined_at: DateTime<Utc>,
    name: String,
    handle: String,
    avatar_url: Option<String>,
}

impl From<MemberRow> for Member {
    fn from(r: MemberRow) -> Self {
        Member {
            user: UserView {
                id: r.user_id.clone(),
                name: r.name,
                handle: r.handle,
                avatar_url: r.avatar_url,
            },
            id: r.id,
            workspace_id: r.workspace_id,
            user_id: r.user_id,
            role: r.role,
            joined_at: r.joined_at,
        }
    }
}

const MEMBER: &str = "SELECT m.id, m.workspace_id, m.user_id, m.role, m.joined_at,
        u.name, u.handle, u.avatar_url
    FROM memberships m JOIN users u ON u.id = m.user_id";

async fn list(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(ws): Path<String>,
) -> Result<Json<Vec<Member>>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, any_member).await?;
    let rows: Vec<MemberRow> = sqlx::query_as(AssertSqlSafe(format!(
        "{MEMBER} WHERE m.workspace_id = $1 ORDER BY m.joined_at"
    )))
    .bind(ws)
    .fetch_all(&s.db)
    .await?;
    Ok(Json(rows.into_iter().map(Member::from).collect()))
}

/// The membership's workspace, for the permission guard.
async fn membership_workspace(s: &AppState, membership: Uuid) -> Result<Uuid, ApiError> {
    let row: Option<(Uuid,)> = sqlx::query_as("SELECT workspace_id FROM memberships WHERE id = $1")
        .bind(membership)
        .fetch_optional(&s.db)
        .await?;
    row.map(|(ws,)| ws)
        .ok_or_else(|| ApiError::not_found("Member not found"))
}

/// What `lock_for_change` read, as it is now.
struct Locked {
    /// the acting person's role; they may have been demoted meanwhile
    actor: Role,
    target: Role,
    owners: usize,
}

/// Locks the membership, the acting person's and every owner's of `ws`, and
/// reads their roles as they are now. Read before the write, a role could
/// change in between: an admin's demotion racing an owner's promotion demoted
/// an owner and could leave a workspace with none, and an admin demoted
/// meanwhile still acted as one. One statement in id order, so two of these
/// never wait on each other.
async fn lock_for_change(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    ws: Uuid,
    membership: Uuid,
    actor: &str,
) -> Result<Locked, ApiError> {
    let rows: Vec<(Uuid, String, String)> = sqlx::query_as(
        "SELECT id, user_id, role FROM memberships
          WHERE workspace_id = $1 AND (id = $2 OR user_id = $3 OR role = 'owner')
          ORDER BY id FOR UPDATE",
    )
    .bind(ws)
    .bind(membership)
    .bind(actor)
    .fetch_all(&mut **tx)
    .await?;
    let role_of =
        |found: Option<&(Uuid, String, String)>| found.and_then(|(_, _, r)| Role::parse(r));
    let target = role_of(rows.iter().find(|(id, _, _)| *id == membership))
        .ok_or_else(|| ApiError::not_found("Member not found"))?;
    let actor = role_of(rows.iter().find(|(_, user, _)| user == actor))
        .filter(|r| r.manage_members())
        .ok_or_else(|| ApiError::forbidden("Your role cannot manage members"))?;
    let owners = rows.iter().filter(|(_, _, r)| r == "owner").count();
    Ok(Locked {
        actor,
        target,
        owners,
    })
}

#[derive(Deserialize)]
struct SetRole {
    role: String,
}

async fn set_role(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(m): Path<String>,
    Json(input): Json<SetRole>,
) -> Result<Json<Member>, ApiError> {
    let m = id(&m)?;
    let ws = membership_workspace(&s, m).await?;
    require(&s.db, ws, &user.id, Role::manage_members).await?;
    let role = Role::parse(&input.role).ok_or_else(|| ApiError::invalid("Unknown role"))?;
    let mut tx = s.db.begin().await?;
    let Locked {
        actor,
        target,
        owners,
    } = lock_for_change(&mut tx, ws, m, &user.id).await?;
    if !actor.can_change(target) || !actor.can_assign(role) {
        return Err(ApiError::forbidden(format!(
            "Role {} cannot assign {}",
            actor.as_str(),
            role.as_str()
        )));
    }
    if target == Role::Owner && role != Role::Owner && owners < 2 {
        return Err(ApiError::conflict(
            "last_owner",
            "A workspace needs an owner",
        ));
    }
    sqlx::query("UPDATE memberships SET role = $2 WHERE id = $1")
        .bind(m)
        .bind(role.as_str())
        .execute(&mut *tx)
        .await?;
    let member: Member =
        sqlx::query_as::<_, MemberRow>(AssertSqlSafe(format!("{MEMBER} WHERE m.id = $1")))
            .bind(m)
            .fetch_one(&mut *tx)
            .await?
            .into();
    tx.commit().await?;
    let body = json!({ "type": "member.updated", "member": &member });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(member))
}

async fn remove(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(m): Path<String>,
) -> Result<StatusCode, ApiError> {
    let m = id(&m)?;
    let ws = membership_workspace(&s, m).await?;
    require(&s.db, ws, &user.id, Role::manage_members).await?;
    let mut tx = s.db.begin().await?;
    let Locked { actor, target, .. } = lock_for_change(&mut tx, ws, m, &user.id).await?;
    if !actor.can_change(target) {
        return Err(ApiError::forbidden(format!(
            "Role {} cannot remove {}",
            actor.as_str(),
            target.as_str()
        )));
    }
    if target == Role::Owner {
        return Err(ApiError::conflict("last_owner", "Transfer ownership first"));
    }
    let removed = sqlx::query("DELETE FROM memberships WHERE id = $1")
        .bind(m)
        .execute(&mut *tx)
        .await?
        .rows_affected()
        > 0;
    tx.commit().await?;
    if removed {
        let body = json!({ "type": "member.removed", "membershipId": m, "workspaceId": ws });
        announce(&s, &workspace_topic(ws), &user, origin, body);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Invite {
    id: Uuid,
    workspace_id: Uuid,
    kind: String,
    github_handle: Option<String>,
    role: String,
    token: String,
    created_at: DateTime<Utc>,
    expires_at: Option<DateTime<Utc>>,
    max_uses: Option<i32>,
    uses: i32,
}

#[derive(sqlx::FromRow)]
struct InviteRow {
    id: Uuid,
    workspace_id: Uuid,
    kind: String,
    github_handle: Option<String>,
    role: String,
    token_secret: Vec<u8>,
    created_at: DateTime<Utc>,
    expires_at: Option<DateTime<Utc>>,
    max_uses: Option<i32>,
    uses: i32,
}

fn invite_aad(id: Uuid) -> Vec<u8> {
    format!("invites.token:{id}").into_bytes()
}

impl InviteRow {
    fn view(self, keys: &Keyring) -> Result<Invite, ApiError> {
        let token = keys
            .decrypt(&self.token_secret, &invite_aad(self.id))
            .map_err(|e| {
                tracing::error!(invite = %self.id, error = %e, "cannot decrypt an invite");
                ApiError::Db(sqlx::Error::Protocol("undecryptable invite".into()))
            })?;
        Ok(Invite {
            id: self.id,
            workspace_id: self.workspace_id,
            kind: self.kind,
            github_handle: self.github_handle,
            role: self.role,
            token: String::from_utf8_lossy(&token).into_owned(),
            created_at: self.created_at,
            expires_at: self.expires_at,
            max_uses: self.max_uses,
            uses: self.uses,
        })
    }
}

/// An invite as events carry it. Every member, viewers included, hears the
/// workspace topic, so the secret stays out; admins read it from the list.
fn without_token(invite: &Invite) -> serde_json::Value {
    let mut value = json!(invite);
    if let Some(fields) = value.as_object_mut() {
        fields.remove("token");
    }
    value
}

const INVITE_COLS: &str = "id, workspace_id, kind, github_handle, role, token_secret,
        created_at, expires_at, max_uses, uses";

async fn invites(
    State(s): State<AppState>,
    user: CurrentUser,
    Path(ws): Path<String>,
) -> Result<Json<Vec<Invite>>, ApiError> {
    let ws = id(&ws)?;
    // the list carries the live links, and a link can make its holder an
    // admin: only people who could create one may read them
    require(&s.db, ws, &user.id, Role::manage_members).await?;
    let rows: Vec<InviteRow> = sqlx::query_as(AssertSqlSafe(format!(
        "SELECT {INVITE_COLS} FROM invites
         WHERE workspace_id = $1 AND (expires_at IS NULL OR expires_at > now())
         ORDER BY created_at"
    )))
    .bind(ws)
    .fetch_all(&s.db)
    .await?;
    rows.into_iter()
        .map(|r| r.view(&s.keys))
        .collect::<Result<_, _>>()
        .map(Json)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct NewInvite {
    kind: String,
    role: String,
    github_handle: Option<String>,
    /// absent: 7 days; null: never
    #[serde(default = "default_hours")]
    expires_in_hours: Option<i64>,
    max_uses: Option<i32>,
}

fn default_hours() -> Option<i64> {
    Some(24 * 7)
}

async fn invite(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(ws): Path<String>,
    Json(input): Json<NewInvite>,
) -> Result<Json<Invite>, ApiError> {
    let ws = id(&ws)?;
    require(&s.db, ws, &user.id, Role::manage_members).await?;
    let role = Role::parse(&input.role)
        .filter(|r| *r != Role::Owner)
        .ok_or_else(|| ApiError::invalid("Unknown role"))?;
    let (handle, hours, max_uses) = match input.kind.as_str() {
        "github" => {
            let h = input
                .github_handle
                .as_deref()
                .unwrap_or("")
                .trim()
                .trim_start_matches('@')
                .to_owned();
            let ok = (1..=39).contains(&h.len())
                && h.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
            if !ok {
                return Err(ApiError::invalid("Enter a valid GitHub username"));
            }
            (Some(h), None, Some(1))
        }
        "link" => {
            if input
                .expires_in_hours
                .is_some_and(|h| !(1..=24 * 365).contains(&h))
            {
                return Err(ApiError::invalid("Expiry must be 1 hour to 1 year"));
            }
            if input.max_uses.is_some_and(|n| !(1..=1000).contains(&n)) {
                return Err(ApiError::invalid("Uses must be 1 to 1000"));
            }
            (None, input.expires_in_hours, input.max_uses)
        }
        _ => return Err(ApiError::invalid("Unknown invite kind")),
    };
    let invite = Uuid::new_v4();
    let token = new_secret("");
    let expires_at = hours.map(|h| Utc::now() + Duration::hours(h));
    let row: InviteRow = sqlx::query_as(AssertSqlSafe(format!(
        "INSERT INTO invites (id, workspace_id, kind, github_handle, role, token_hash, token_secret,
                              expires_at, max_uses, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING {INVITE_COLS}"
    )))
    .bind(invite)
    .bind(ws)
    .bind(&input.kind)
    .bind(&handle)
    .bind(role.as_str())
    .bind(hash_secret(&token))
    .bind(s.keys.encrypt(token.as_bytes(), &invite_aad(invite)))
    .bind(expires_at)
    .bind(max_uses)
    .bind(&user.id)
    .fetch_one(&s.db)
    .await?;
    let invite = row.view(&s.keys)?;
    let body = json!({ "type": "invite.created", "invite": without_token(&invite) });
    announce(&s, &workspace_topic(ws), &user, origin, body);
    Ok(Json(invite))
}

async fn revoke(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(inv): Path<String>,
) -> Result<StatusCode, ApiError> {
    let inv = id(&inv)?;
    let ws: Option<(Uuid,)> = sqlx::query_as("SELECT workspace_id FROM invites WHERE id = $1")
        .bind(inv)
        .fetch_optional(&s.db)
        .await?;
    let (ws,) = ws.ok_or_else(|| ApiError::not_found("Invite not found"))?;
    require(&s.db, ws, &user.id, Role::manage_members).await?;
    let revoked = sqlx::query("DELETE FROM invites WHERE id = $1")
        .bind(inv)
        .execute(&s.db)
        .await?
        .rows_affected()
        > 0;
    if revoked {
        let body = json!({ "type": "invite.revoked", "inviteId": inv, "workspaceId": ws });
        announce(&s, &workspace_topic(ws), &user, origin, body);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
struct Workspace {
    id: Uuid,
    slug: String,
    name: String,
    created_at: DateTime<Utc>,
}

/// An invite as accepting it needs it, without the secret.
#[derive(sqlx::FromRow)]
struct Pending {
    id: Uuid,
    workspace_id: Uuid,
    kind: String,
    github_handle: Option<String>,
    role: String,
    expires_at: Option<DateTime<Utc>>,
    max_uses: Option<i32>,
    uses: i32,
}

async fn accept(
    State(s): State<AppState>,
    user: CurrentUser,
    origin: Origin,
    Path(token): Path<String>,
) -> Result<Json<Workspace>, ApiError> {
    let mut tx = s.db.begin().await?;
    // locked, so two people on the last use cannot both get in
    let row: Option<Pending> = sqlx::query_as(
        "SELECT id, workspace_id, kind, github_handle, role, expires_at, max_uses, uses
             FROM invites WHERE token_hash = $1 FOR UPDATE",
    )
    .bind(hash_secret(&token))
    .fetch_optional(&mut *tx)
    .await?;
    let Pending {
        id: invite,
        workspace_id: ws,
        kind,
        github_handle: handle,
        role,
        expires_at,
        max_uses,
        uses,
    } = row.ok_or_else(|| ApiError::not_found("Invite not found"))?;
    if expires_at.is_some_and(|at| at <= Utc::now()) {
        return Err(ApiError::gone("expired", "This invite has expired"));
    }
    if kind == "github"
        && !handle
            .as_deref()
            .is_some_and(|h| h.eq_ignore_ascii_case(&user.handle))
    {
        return Err(ApiError::forbidden("This invite is for someone else"));
    }
    // inside the transaction, not a read before it: two invites to one
    // workspace accepted at once both saw "not a member" and the second
    // insert failed as a 500 on the unique key
    let joins = sqlx::query(
        "INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, $3)
         ON CONFLICT (workspace_id, user_id) DO NOTHING",
    )
    .bind(ws)
    .bind(&user.id)
    .bind(&role)
    .execute(&mut *tx)
    .await?
    .rows_affected()
        > 0;
    let uses = if joins { uses + 1 } else { uses };
    // a GitHub invite is for one person: used up once they open it, even if
    // they were already in, so it does not wait in the list forever
    let used_up = kind == "github" || max_uses.is_some_and(|m| uses >= m);
    if used_up {
        sqlx::query("DELETE FROM invites WHERE id = $1")
            .bind(invite)
            .execute(&mut *tx)
            .await?;
    } else if joins {
        sqlx::query("UPDATE invites SET uses = $2 WHERE id = $1")
            .bind(invite)
            .bind(uses)
            .execute(&mut *tx)
            .await?;
    }
    let workspace =
        sqlx::query_as("SELECT id, slug, name, created_at FROM workspaces WHERE id = $1")
            .bind(ws)
            .fetch_one(&mut *tx)
            .await?;
    // read inside the transaction, so the events describe this write
    let member: Option<Member> = if joins {
        let row: MemberRow = sqlx::query_as(AssertSqlSafe(format!(
            "{MEMBER} WHERE m.workspace_id = $1 AND m.user_id = $2"
        )))
        .bind(ws)
        .bind(&user.id)
        .fetch_one(&mut *tx)
        .await?;
        Some(row.into())
    } else {
        None
    };
    let still_open: Option<InviteRow> = if joins && !used_up {
        Some(
            sqlx::query_as(AssertSqlSafe(format!(
                "SELECT {INVITE_COLS} FROM invites WHERE id = $1"
            )))
            .bind(invite)
            .fetch_one(&mut *tx)
            .await?,
        )
    } else {
        None
    };
    tx.commit().await?;
    // same events, in the same order, as the mock's acceptInvite
    let topic = workspace_topic(ws);
    let mut events = Vec::new();
    if let Some(member) = member {
        events.push(json!({ "type": "member.added", "member": member }));
    }
    if let Some(row) = still_open {
        let invite = row.view(&s.keys)?;
        events.push(json!({ "type": "invite.updated", "invite": without_token(&invite) }));
    }
    if used_up {
        events.push(json!({ "type": "invite.revoked", "inviteId": invite, "workspaceId": ws }));
    }
    for body in events {
        announce(&s, &topic, &user, origin.clone(), body);
    }
    Ok(Json(workspace))
}
