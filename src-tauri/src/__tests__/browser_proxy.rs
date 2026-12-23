#[path = "browser_proxy/headers.rs"]
mod headers;
#[path = "browser_proxy/http.rs"]
mod http;
#[path = "browser_proxy/support.rs"]
mod support;
#[path = "browser_proxy/urls.rs"]
mod urls;
#[path = "browser_proxy/websocket.rs"]
mod websocket;

#[test]
fn proxy_registry_shutdown_drains_and_signals_entries() {
    let (shutdown, mut receiver) = tokio::sync::oneshot::channel();
    let mut registry = super::ProxyRegistry::default();
    registry.entries.insert(
        "http://example.com".into(),
        super::ProxyEntry {
            port: 12345,
            shutdown,
        },
    );

    registry.shutdown();

    assert!(registry.entries.is_empty());
    assert!(receiver.try_recv().is_ok());
}
