mod graph;
mod server;

use piettro_control::ControlError;

pub use server::AppControl;

pub(crate) fn invalid_input(message: impl Into<String>) -> ControlError {
    ControlError {
        code: "invalid_input".into(),
        message: message.into(),
    }
}
