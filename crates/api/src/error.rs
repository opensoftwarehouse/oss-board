use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;

/// Every failure leaves the API as `{ status, code, message }`, the shape the
/// web app's `ApiError` reads. `code` is stable and meant for code;
/// `message` is for people and may change.
#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error(transparent)]
    Db(#[from] sqlx::Error),
}

#[derive(Serialize)]
struct Body<'a> {
    status: u16,
    code: &'a str,
    message: String,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code, message) = match &self {
            // database errors can carry table names and values: log them, never send them
            ApiError::Db(e) => {
                tracing::error!(error = %e, "database error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal",
                    "Something went wrong on our side".to_owned(),
                )
            }
        };
        let body = Body {
            status: status.as_u16(),
            code,
            message,
        };
        (status, Json(body)).into_response()
    }
}
