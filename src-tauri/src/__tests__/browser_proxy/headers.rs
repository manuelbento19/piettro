use super::super::rewrite::{rewrite_redirect, rewrite_set_cookie, sanitize_csp};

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
            "sid=1; Path=/; HttpOnly",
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
