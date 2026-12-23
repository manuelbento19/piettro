use super::super::preview_url_with;
use super::support::{
    authority_from_url, recv, send_request, spawn_websocket_upstream, test_tls_root,
};

#[test]
fn proxy_relays_websocket_upgrades() {
    assert_websocket_upgrade(false);
}

#[test]
fn https_proxy_relays_secure_websocket_upgrades() {
    assert_websocket_upgrade(true);
}

fn assert_websocket_upgrade(tls: bool) {
    let (authority, requests) = spawn_websocket_upstream(tls);
    let scheme = if tls { "https" } else { "http" };
    let proxy = preview_url_with(
        &format!("{scheme}://{authority}/hmr"),
        tls.then(test_tls_root),
    )
    .expect("websocket preview url");
    let proxy_authority = authority_from_url(&proxy).to_string();
    let proxy_origin = format!("http://{proxy_authority}");
    let target_origin = format!("{scheme}://{authority}");
    let handshake = format!(
        "GET /hmr HTTP/1.1\r\nHost: {proxy_authority}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nOrigin: {proxy_origin}\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\nping"
    );
    let response = send_request(&proxy, &handshake);

    assert!(response.starts_with("HTTP/1.1 101 Switching Protocols\r\n"));
    assert!(
        response.ends_with("\r\n\r\nping"),
        "unexpected websocket response: {response:?}"
    );
    let captured = recv(&requests);
    assert_eq!(captured.uri, "/hmr");
    assert_eq!(captured.header("host"), authority);
    assert_eq!(captured.header("origin"), target_origin);
    assert!(
        captured
            .header("connection")
            .eq_ignore_ascii_case("upgrade")
    );
    assert!(captured.header("upgrade").eq_ignore_ascii_case("websocket"));
    assert_eq!(
        captured.header("sec-websocket-key"),
        "dGhlIHNhbXBsZSBub25jZQ=="
    );
}
