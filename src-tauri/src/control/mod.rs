mod bridge;
mod canvas;
mod dispatch;
mod graph;
mod messaging;
mod notes;
mod server;
mod validation;

use piettro_control::ControlError;
use piettro_control::protocol::{ControlRequest, ControlResponse};

use crate::errors::AppError;

pub use server::AppControl;

pub(crate) fn invalid_input(message: impl Into<String>) -> ControlError {
    ControlError {
        code: "invalid_input".into(),
        message: message.into(),
    }
}

pub(super) fn control_failure(request: &ControlRequest, error: ControlError) -> ControlResponse {
    ControlResponse::error(request.id.clone(), &error.code, error.message)
}

pub(super) fn workspace_mismatch_error() -> ControlError {
    ControlError {
        code: "workspace_mismatch".into(),
        message: "the request workspace does not match the open workspace".into(),
    }
}

pub(super) fn workspace_mismatch(request: &ControlRequest) -> ControlResponse {
    control_failure(request, workspace_mismatch_error())
}

pub(super) fn control_error_response(request: &ControlRequest, error: AppError) -> ControlResponse {
    ControlResponse::error(request.id.clone(), error.code(), error.to_string())
}
