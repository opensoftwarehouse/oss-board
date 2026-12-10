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
    /// A failure we chose to report: the caller did something we refuse.
    #[error("{code}: {message}")]
    Refused {
        status: StatusCode,
        code: &'static str,
        message: String,
    },
}

impl ApiError {
    fn refused(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        ApiError::Refused {
            status,
            code,
            message: message.into(),
        }
    }
    pub fn unauthorized() -> Self {
        Self::refused(StatusCode::UNAUTHORIZED, "unauthorized", "Sign in first")
    }
    pub fn forbidden(message: impl Into<String>) -> Self {
        Self::refused(StatusCode::FORBIDDEN, "forbidden", message)
    }
    pub fn not_found(message: impl Into<String>) -> Self {
        Self::refused(StatusCode::NOT_FOUND, "not_found", message)
    }
    pub fn invalid(message: impl Into<String>) -> Self {
        Self::refused(StatusCode::UNPROCESSABLE_ENTITY, "invalid", message)
    }
    pub fn conflict(code: &'static str, message: impl Into<String>) -> Self {
        Self::refused(StatusCode::CONFLICT, code, message)
    }
    pub fn gone(code: &'static str, message: impl Into<String>) -> Self {
        Self::refused(StatusCode::GONE, code, message)
    }
    /// Something we depend on is down: the client should retry, not sign out.
    pub fn unavailable(message: impl Into<String>) -> Self {
        Self::refused(StatusCode::SERVICE_UNAVAILABLE, "unavailable", message)
    }
    pub fn too_large(message: impl Into<String>) -> Self {
        Self::refused(StatusCode::PAYLOAD_TOO_LARGE, "too_large", message)
    }
}

#[derive(Serialize)]
struct Body<'a> {
    status: u16,
    code: &'a str,
    message: String,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code, message) = match self {
            // database errors can carry table names and values: log them, never send them
            ApiError::Db(e) => {
                tracing::error!(error = %e, "database error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal",
                    "Something went wrong on our side".to_owned(),
                )
            }
            ApiError::Refused {
                status,
                code,
                message,
            } => (status, code, message),
        };
        let body = Body {
            status: status.as_u16(),
            code,
            message,
        };
        (status, Json(body)).into_response()
    }
}
