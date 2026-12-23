use crate::errors::AppResult;

/// Return the URL the browser node should load in its iframe.
///
/// `http://` and `https://` targets are routed through a loopback proxy that
/// strips frame-blocking headers; other schemes pass through.
#[tauri::command]
pub fn browser_preview_url(url: String) -> AppResult<String> {
    crate::browser::preview_url(&url)
}
