mod client;
mod config;
mod forward;
mod policy;
mod rewrite;

use std::collections::HashMap;
use std::io;
use std::net::TcpListener;
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;

use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use tokio::net::TcpListener as TokioTcpListener;

use url::Url;

use crate::errors::{AppError, AppResult};
use client::build_client;
use config::ProxyConfig;
use forward::{ProxyState, proxy_request};
use rewrite::has_http_scheme;

struct ProxyEntry {
    port: u16,
    shutdown: tokio::sync::oneshot::Sender<()>,
}

#[derive(Default)]
struct ProxyRegistry {
    entries: HashMap<String, ProxyEntry>,
}

impl ProxyRegistry {
    fn shutdown(&mut self) {
        for (_, entry) in self.entries.drain() {
            let _ = entry.shutdown.send(());
        }
    }
}

static PROXIES: OnceLock<Mutex<ProxyRegistry>> = OnceLock::new();

/// Rewrite an `http://` or `https://` URL to a loopback proxy that strips
/// frame-blocking headers from the upstream response. Other schemes are
/// returned unchanged.
pub fn preview_url(url: &str) -> AppResult<String> {
    preview_url_with(url, None)
}

fn preview_url_with(url: &str, tls_root: Option<Vec<u8>>) -> AppResult<String> {
    let trimmed = url.trim();
    if !has_http_scheme(trimmed) {
        return Ok(trimmed.to_string());
    }
    let rest = &trimmed[trimmed.find("://").unwrap_or_default() + 3..];
    let split = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let authority = &rest[..split];
    if authority.is_empty()
        || authority.contains('@')
        || authority.ends_with(':')
        || authority
            .chars()
            .any(|c| c.is_whitespace() || c.is_control())
    {
        return Err(invalid_url());
    }
    let parsed = Url::parse(trimmed).map_err(|_| invalid_url())?;
    if parsed.port() == Some(0) {
        return Err(invalid_url());
    }

    let tail = &rest[split..];
    let path = if tail.is_empty() {
        "/".to_string()
    } else if tail.starts_with('/') {
        tail.to_string()
    } else {
        format!("/{tail}")
    };
    let port = proxy_port_for(&parsed.origin().ascii_serialization(), tls_root)?;
    Ok(format!("http://127.0.0.1:{port}{path}"))
}

fn invalid_url() -> AppError {
    AppError::InvalidInput("browser preview URL is invalid".into())
}

/// Stop every browser preview proxy and release its loopback port.
pub fn shutdown() {
    let Some(registry) = PROXIES.get() else {
        return;
    };
    match registry.lock() {
        Ok(mut registry) => registry.shutdown(),
        Err(_) => log::debug!("browser proxy registry is unavailable during shutdown"),
    }
}

fn proxy_port_for(origin: &str, tls_root: Option<Vec<u8>>) -> AppResult<u16> {
    let registry = PROXIES.get_or_init(|| Mutex::new(ProxyRegistry::default()));
    let mut registry = registry
        .lock()
        .map_err(|_| AppError::Io(io::Error::other("browser proxy registry is unavailable")))?;
    if let Some(entry) = registry.entries.get(origin) {
        return Ok(entry.port);
    }

    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    listener.set_nonblocking(true)?;
    let port = listener.local_addr()?.port();
    let client = build_client(tls_root.as_deref())?;
    let target_origin = origin.to_string();
    let (shutdown, shutdown_rx) = tokio::sync::oneshot::channel();
    thread::Builder::new()
        .name("piettro-browser-proxy".into())
        .spawn(move || run_proxy(listener, target_origin, port, tls_root, client, shutdown_rx))?;
    registry
        .entries
        .insert(origin.to_string(), ProxyEntry { port, shutdown });
    Ok(port)
}

fn run_proxy(
    listener: TcpListener,
    target_origin: String,
    proxy_port: u16,
    tls_root: Option<Vec<u8>>,
    client: reqwest::Client,
    mut shutdown: tokio::sync::oneshot::Receiver<()>,
) {
    let Ok(runtime) = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .inspect_err(|error| log::debug!("browser proxy runtime failed: {error}"))
    else {
        return;
    };
    let state = Arc::new(ProxyState {
        config: ProxyConfig::new(target_origin, proxy_port, tls_root),
        client,
    });
    runtime.block_on(async move {
        let Ok(listener) = TokioTcpListener::from_std(listener)
            .inspect_err(|error| log::debug!("browser proxy listener failed: {error}"))
        else {
            return;
        };
        loop {
            tokio::select! {
                _ = &mut shutdown => break,
                accepted = listener.accept() => {
                    let (client, _) = match accepted {
                        Ok(pair) => pair,
                        Err(error) => {
                            log::debug!("browser proxy accept failed: {error}");
                            continue;
                        }
                    };
                    let state = Arc::clone(&state);
                    tokio::spawn(async move {
                        let service =
                            service_fn(move |request| proxy_request(request, Arc::clone(&state)));
                        if let Err(error) = http1::Builder::new()
                            .keep_alive(false)
                            .title_case_headers(true)
                            .serve_connection(TokioIo::new(client), service)
                            .with_upgrades()
                            .await
                        {
                            log::debug!("browser proxy connection failed: {error}");
                        }
                    });
                }
            }
        }
    });
}

#[cfg(test)]
#[path = "../__tests__/browser_proxy.rs"]
mod tests;
