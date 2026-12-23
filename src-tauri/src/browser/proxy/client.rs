use std::io;
#[cfg(test)]
use std::sync::Arc;
use std::sync::Once;
use std::time::Duration;

use reqwest::redirect::Policy;
use rustls::crypto;

use crate::errors::{AppError, AppResult};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

#[cfg(test)]
#[allow(deprecated)]
pub(super) fn crypto_provider() -> Arc<crypto::CryptoProvider> {
    Arc::new(crypto::ring::default_provider())
}

#[allow(deprecated)]
fn install_crypto_provider() {
    static INSTALL: Once = Once::new();
    INSTALL.call_once(|| {
        let _ = crypto::ring::default_provider().install_default();
    });
}

pub(super) fn build_client(tls_root: Option<&[u8]>) -> AppResult<reqwest::Client> {
    install_crypto_provider();
    let mut builder = reqwest::Client::builder()
        .redirect(Policy::none())
        .no_proxy()
        .http1_only()
        .http1_title_case_headers()
        .tls_backend_rustls()
        .connect_timeout(CONNECT_TIMEOUT);
    if let Some(root) = tls_root {
        let certificate = reqwest::Certificate::from_der(root)
            .map_err(|error| AppError::InvalidInput(error.to_string()))?;
        builder = builder.tls_certs_only([certificate]);
    }
    builder
        .build()
        .map_err(|error| AppError::Io(io::Error::other(error)))
}
