//! The REST surface of `ApiClient` (apps/web/src/lib/api/client.ts).

use axum::Router;

use crate::AppState;

mod members;
mod tasks;
mod tokens;
mod workspaces;
pub(crate) mod ws;

pub fn routes() -> Router<AppState> {
    Router::new()
        .merge(workspaces::routes())
        .merge(tasks::routes())
        .merge(members::routes())
        .merge(tokens::routes())
}
