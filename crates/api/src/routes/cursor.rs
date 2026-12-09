//! The signed-in person's cursor skin (ADR 0023): how their pointer looks on
//! other people's boards. Kept on the user, so it follows them to any browser.

use axum::{Json, Router, extract::State, routing::patch};
use serde::{Deserialize, Serialize};

use crate::{AppState, auth::CurrentUser, error::ApiError};

pub fn routes() -> Router<AppState> {
    Router::new().route("/me/cursor", patch(update))
}

/// The label hues (ADR 0015): each theme renders them legibly.
const COLORS: [&str; 9] = [
    "gray", "red", "orange", "yellow", "green", "teal", "blue", "violet", "pink",
];
const SHAPES: [&str; 3] = ["arrow", "dot", "ring"];
/// Fixed steps: a free size would let one cursor cover the cards.
const SIZES: [&str; 3] = ["s", "m", "l"];

#[derive(Serialize, Deserialize)]
pub struct Skin {
    color: String,
    shape: String,
    size: String,
}

async fn update(
    State(s): State<AppState>,
    user: CurrentUser,
    Json(skin): Json<Skin>,
) -> Result<Json<Skin>, ApiError> {
    let known = COLORS.contains(&skin.color.as_str())
        && SHAPES.contains(&skin.shape.as_str())
        && SIZES.contains(&skin.size.as_str());
    if !known {
        return Err(ApiError::invalid("Unknown colour, shape or size"));
    }
    sqlx::query("UPDATE users SET cursor = $2, updated_at = now() WHERE id = $1")
        .bind(&user.id)
        .bind(sqlx::types::Json(&skin))
        .execute(&s.db)
        .await?;
    Ok(Json(skin))
}
