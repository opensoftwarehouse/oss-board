//! The REST surface of `ApiClient` (apps/web/src/lib/api/client.ts).

use axum::Router;

use crate::{AppState, error::ApiError};

pub(crate) mod attachments;
mod cursor;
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
        .merge(cursor::routes())
        .merge(tokens::routes())
}

/// Longest texts the API stores, in characters. The web forms use the same
/// numbers; without a cap one member could make every board load and every
/// realtime fan-out carry megabytes.
pub(crate) const NAME_MAX: usize = 80;
pub(crate) const LABEL_MAX: usize = 60;
pub(crate) const TITLE_MAX: usize = 500;
pub(crate) const DESCRIPTION_MAX: usize = 100_000;

/// A 422 naming `what` when `text` is longer than `max` characters.
pub(crate) fn fits(text: &str, max: usize, what: &str) -> Result<(), ApiError> {
    if text.chars().count() > max {
        return Err(ApiError::invalid(format!(
            "{what} is too long (at most {max} characters)"
        )));
    }
    Ok(())
}
