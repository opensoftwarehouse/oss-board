//! The REST surface of `ApiClient` (apps/web/src/lib/api/client.ts).

use axum::Router;

use crate::AppState;

mod attachments;
mod cursor;
mod members;
mod tasks;
mod tokens;
mod workspaces;
pub(crate) mod ws;

pub fn routes() -> Router<AppState> {
    Router::new()
        .merge(workspaces::routes())
        .merge(attachments::routes())
        .merge(tasks::routes())
        .merge(members::routes())
        .merge(cursor::routes())
        .merge(tokens::routes())
}
