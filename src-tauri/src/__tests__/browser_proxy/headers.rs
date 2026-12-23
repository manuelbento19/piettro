use hyper::header::{self, HeaderMap, HeaderValue};

use super::super::config::ProxyConfig;
use super::super::policy::{request_headers, response_headers};
use super::super::rewrite::{rewrite_redirect, rewrite_set_cookie, sanitize_csp};

#[test]
fn header_policies_rewrite_and_strip_headers() {
    let config = ProxyConfig::new("http://example.com".into(), 4555, None);
    let mut request = HeaderMap::new();
    request.insert(header::HOST, HeaderValue::from_static("127.0.0.1:4555"));
    request.insert(
        header::ORIGIN,
        HeaderValue::from_static("http://127.0.0.1:4555"),
    );
    request.insert(
        header::REFERER,
        HeaderValue::from_static("http://127.0.0.1:4555/page"),
    );
    request.insert(header::CONNECTION, HeaderValue::from_static("keep-alive"));
    request.insert("proxy-connection", HeaderValue::from_static("keep-alive"));
    request.insert("x-custom", HeaderValue::from_static("kept"));

    let rewritten = request_headers(&request, &config, false);
    assert!(!rewritten.contains_key(header::HOST));
    assert_eq!(rewritten.get(header::ORIGIN).unwrap(), "http://example.com");
    assert_eq!(
        rewritten.get(header::REFERER).unwrap(),
        "http://example.com/page"
    );
    assert!(!rewritten.contains_key(header::CONNECTION));
    assert!(!rewritten.contains_key("proxy-connection"));
    assert_eq!(rewritten.get("x-custom").unwrap(), "kept");

    let upgraded = request_headers(&request, &config, true);
    assert_eq!(upgraded.get(header::CONNECTION).unwrap(), "keep-alive");

    let mut response = HeaderMap::new();
    response.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    response.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; frame-ancestors *; upgrade-insecure-requests",
        ),
    );
    response.insert(
        header::LOCATION,
        HeaderValue::from_static("http://example.com/next"),
    );
    response.insert(
        header::SET_COOKIE,
        HeaderValue::from_static("sid=1; Domain=example.com; Path=/"),
    );
    response.insert("x-custom", HeaderValue::from_static("kept"));

    let outgoing = response_headers(&response, &config, false);
    assert!(!outgoing.contains_key(header::X_FRAME_OPTIONS));
    assert_eq!(outgoing.get(header::CONNECTION).unwrap(), "close");
    assert_eq!(
        outgoing.get(header::CONTENT_SECURITY_POLICY).unwrap(),
        "default-src 'self'"
    );
    assert_eq!(
        outgoing.get(header::LOCATION).unwrap(),
        "http://127.0.0.1:4555/next"
    );
    assert_eq!(outgoing.get(header::SET_COOKIE).unwrap(), "sid=1; Path=/");
    assert_eq!(outgoing.get("x-custom").unwrap(), "kept");

    let mut upgrade = HeaderMap::new();
    upgrade.insert(header::CONNECTION, HeaderValue::from_static("Upgrade"));
    upgrade.insert(header::UPGRADE, HeaderValue::from_static("websocket"));
    let outgoing = response_headers(&upgrade, &config, true);
    assert_eq!(outgoing.get(header::CONNECTION).unwrap(), "Upgrade");
    assert_eq!(outgoing.get(header::UPGRADE).unwrap(), "websocket");
}

#[test]
fn header_helpers_handle_edge_cases() {
    for (value, expected) in [
        (
            "default-src 'self'; FRAME-ANCESTORS *; upgrade-insecure-requests; img-src data:",
            Some("default-src 'self'; img-src data:"),
        ),
        ("frame-ancestors 'none'; upgrade-insecure-requests", None),
    ] {
        assert_eq!(sanitize_csp(value).as_deref(), expected);
    }
    for (value, expected) in [
        (
            "sid=1; Domain=.example.com; Path=/; HttpOnly",
            "sid=1; HttpOnly; Path=/",
        ),
        ("sid=1; domain=localhost; Secure", "sid=1; Secure"),
    ] {
        assert_eq!(rewrite_set_cookie(value), expected);
    }
    let no_resolve = |_: &str| None;
    for (value, target, expected) in [
        (
            "//example.com:3000/next",
            "http://example.com:3000",
            "http://127.0.0.1:4555/next",
        ),
        (
            "http://example.com:3000/next",
            "http://example.com:3000",
            "http://127.0.0.1:4555/next",
        ),
        (
            "https://example.com:3443/next",
            "https://example.com:3443",
            "http://127.0.0.1:4555/next",
        ),
        (
            "//example.com:3000.evil/next",
            "http://example.com:3000",
            "//example.com:3000.evil/next",
        ),
        (
            "https://other.test/a",
            "http://example.com:3000",
            "https://other.test/a",
        ),
    ] {
        assert_eq!(
            rewrite_redirect(value, target, "http://127.0.0.1:4555", &no_resolve),
            expected
        );
    }
    let resolve = |url: &str| {
        url.strip_prefix("https://other.test")
            .map(|rest| format!("http://127.0.0.1:7777{rest}"))
    };
    for (value, expected) in [
        ("https://other.test/a?b=1", "http://127.0.0.1:7777/a?b=1"),
        ("//other.test/a", "http://127.0.0.1:7777/a"),
        ("https://unresolved.test/a", "https://unresolved.test/a"),
        ("/relative", "/relative"),
    ] {
        assert_eq!(
            rewrite_redirect(
                value,
                "https://example.com:443",
                "http://127.0.0.1:4555",
                &resolve
            ),
            expected
        );
    }
}
