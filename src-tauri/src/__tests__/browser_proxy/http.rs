use std::net::TcpListener;
use std::thread;

use super::super::{preview_url, preview_url_with};
use super::support::{
    MockResponse, authority_from_url, recv, send_request, spawn_mock, test_tls_root,
};

#[test]
fn proxy_rewrites_requests_and_strips_frame_blocking_headers() {
    assert_proxy_headers(false);
}

#[test]
fn https_proxy_negotiates_tls_and_rewrites_https_urls() {
    assert_proxy_headers(true);
}

fn assert_proxy_headers(tls: bool) {
    let scheme = if tls { "https" } else { "http" };
    let (authority, requests) = spawn_mock(tls, move |_, authority| {
        MockResponse::new(302)
            .header("location", format!("{scheme}://{authority}/next"))
            .header(
                "set-cookie",
                format!("sid=abc; Domain={authority}; Path=/; HttpOnly"),
            )
            .header("x-frame-options", "SAMEORIGIN")
            .header(
                "content-security-policy",
                "default-src 'self'; upgrade-insecure-requests; frame-ancestors 'self'; script-src 'self'",
            )
            .header("content-type", "text/plain")
            .body("hello")
    });
    let target = format!("{scheme}://{authority}/start?x=1");
    let proxy = preview_url_with(&target, tls.then(test_tls_root)).expect("preview url");
    let proxy_authority = authority_from_url(&proxy);
    let proxy_origin = format!("http://{proxy_authority}");
    let target_origin = format!("{scheme}://{authority}");

    let root_proxy = preview_url(&format!("{scheme}://{authority}")).expect("root preview url");
    assert!(root_proxy.ends_with('/'));
    assert_eq!(authority_from_url(&root_proxy), proxy_authority);
    assert!(proxy.ends_with("/start?x=1"));

    let request = format!(
        "GET /start?x=1 HTTP/1.1\r\nHost: {proxy_authority}\r\nOrigin: {proxy_origin}\r\nReferer: {proxy_origin}/page\r\nUpgrade-Insecure-Requests: 1\r\n\r\n"
    );
    let response = send_request(&proxy, &request);
    let captured = recv(&requests);
    assert_eq!(captured.method, "GET");
    assert_eq!(captured.uri, "/start?x=1");
    assert_eq!(captured.header("host"), authority);
    assert_eq!(captured.header("origin"), target_origin);
    assert_eq!(captured.header("referer"), format!("{target_origin}/page"));
    assert_eq!(captured.header("upgrade-insecure-requests"), "1");
    assert_eq!(captured.header("connection"), "close");
    assert!(
        captured
            .headers
            .values()
            .all(|value| !value.to_str().unwrap_or("").contains(proxy_authority))
    );

    let lower_response = response.to_ascii_lowercase();
    assert!(response.starts_with("HTTP/1.1 302 Found\r\n"));
    assert!(response.ends_with("\r\n\r\nhello"));
    assert!(!lower_response.contains("x-frame-options"));
    assert!(!lower_response.contains("frame-ancestors"));
    assert!(!lower_response.contains("upgrade-insecure-requests"));
    assert!(
        response.contains("Content-Security-Policy: default-src 'self'; script-src 'self'\r\n")
    );
    assert!(response.contains(&format!("Location: {proxy_origin}/next\r\n")));
    assert!(response.contains("Set-Cookie: sid=abc; Path=/; HttpOnly\r\n"));
    assert!(!response.contains("Domain="));
}

#[test]
fn upstream_eof_before_response_returns_bad_gateway() {
    let listener = TcpListener::bind(("127.0.0.1", 0)).expect("bind eof upstream");
    let authority = listener.local_addr().expect("eof upstream address");
    thread::spawn(move || listener.accept().expect("accept proxy connection"));
    let proxy = preview_url(&format!("http://{authority}/")).expect("preview url");
    let proxy_authority = authority_from_url(&proxy);
    let request = format!("GET / HTTP/1.1\r\nHost: {proxy_authority}\r\nConnection: close\r\n\r\n");
    let response = send_request(&proxy, &request);
    assert!(response.starts_with("HTTP/1.1 502 Bad Gateway\r\n"));
    assert!(response.contains("Could not reach"));
}

#[test]
fn proxy_follows_cross_scheme_redirects_through_a_new_proxy_port() {
    let (https_authority, https_requests) = spawn_mock(true, |_, _| MockResponse::ok("secure"));
    let redirect_authority = https_authority.clone();
    let (http_authority, http_requests) = spawn_mock(false, move |_, _| {
        MockResponse::new(302)
            .header(
                "location",
                format!("https://{redirect_authority}/landing?x=1"),
            )
            .header("x-frame-options", "DENY")
    });
    let proxy = preview_url_with(&format!("http://{http_authority}/"), Some(test_tls_root()))
        .expect("http preview");
    let proxy_authority = authority_from_url(&proxy).to_string();
    let request = format!("GET / HTTP/1.1\r\nHost: {proxy_authority}\r\nConnection: close\r\n\r\n");
    let response = send_request(&proxy, &request);
    assert!(response.starts_with("HTTP/1.1 302 Found\r\n"));
    assert!(!response.to_ascii_lowercase().contains("x-frame-options"));
    let location = response
        .lines()
        .find_map(|line| line.strip_prefix("Location: "))
        .expect("redirect location");
    assert!(location.starts_with("http://127.0.0.1:"));
    assert!(location.ends_with("/landing?x=1"));
    assert_ne!(authority_from_url(location), proxy_authority);

    let redirect_proxy_authority = authority_from_url(location).to_string();
    let redirected = send_request(
        location,
        &format!(
            "GET /landing?x=1 HTTP/1.1\r\nHost: {redirect_proxy_authority}\r\nConnection: close\r\n\r\n"
        ),
    );
    assert!(redirected.starts_with("HTTP/1.1 200 OK\r\n"));
    assert!(redirected.ends_with("\r\n\r\nsecure"));

    let first = recv(&http_requests);
    assert_eq!(first.uri, "/");
    let second = recv(&https_requests);
    assert_eq!(second.uri, "/landing?x=1");
    assert_eq!(second.header("host"), https_authority);
}

#[test]
fn proxy_forwards_request_bodies() {
    let (authority, requests) = spawn_mock(false, |_, _| MockResponse::ok("ok"));
    let proxy = preview_url(&format!("http://{authority}/submit")).expect("preview url");
    let proxy_authority = authority_from_url(&proxy).to_string();
    let request = format!(
        "POST /submit HTTP/1.1\r\nHost: {proxy_authority}\r\nContent-Type: text/plain\r\nContent-Length: 11\r\n\r\nhello world"
    );
    let response = send_request(&proxy, &request);
    assert!(response.ends_with("\r\n\r\nok"));

    let captured = recv(&requests);
    assert_eq!(captured.method, "POST");
    assert_eq!(captured.uri, "/submit");
    assert_eq!(captured.body.as_ref(), b"hello world");
}

#[test]
fn chunked_request_bodies_are_forwarded() {
    let (authority, requests) = spawn_mock(false, |_, _| MockResponse::ok("ok"));
    let proxy = preview_url(&format!("http://{authority}/chunks")).expect("preview url");
    let proxy_authority = authority_from_url(&proxy).to_string();
    let request = format!(
        "POST /chunks HTTP/1.1\r\nHost: {proxy_authority}\r\nTransfer-Encoding: chunked\r\n\r\n5;ext=1\r\nhello\r\n4\r\n wor\r\n2\r\nld\r\n0\r\nX-Trailer: yes\r\n\r\n"
    );
    let response = send_request(&proxy, &request);
    assert!(response.ends_with("\r\n\r\nok"));

    let captured = recv(&requests);
    assert_eq!(captured.method, "POST");
    assert_eq!(captured.uri, "/chunks");
    assert_eq!(captured.body.as_ref(), b"hello world");
}

#[test]
fn streaming_responses_are_resent_as_valid_chunked_bodies() {
    let (authority, requests) = spawn_mock(false, |_, _| {
        MockResponse::new(200).chunks(&["hello", " world"])
    });
    let proxy = preview_url(&format!("http://{authority}/stream")).expect("preview url");
    let proxy_authority = authority_from_url(&proxy);
    let request =
        format!("GET /stream HTTP/1.1\r\nHost: {proxy_authority}\r\nConnection: close\r\n\r\n");
    let response = send_request(&proxy, &request);
    let captured = recv(&requests);
    assert_eq!(captured.uri, "/stream");

    let (head, body) = response.split_once("\r\n\r\n").expect("response head");
    assert!(head.starts_with("HTTP/1.1 200 OK\r\n"));
    assert!(
        head.to_ascii_lowercase()
            .contains("transfer-encoding: chunked")
    );
    assert_eq!(decode_chunked(body), "hello world");
}

fn decode_chunked(mut body: &str) -> String {
    let mut output = String::new();
    loop {
        let (line, rest) = body.split_once("\r\n").expect("chunk line");
        let size_text = line.split(';').next().unwrap_or("").trim();
        let size = usize::from_str_radix(size_text, 16).expect("chunk size");
        if size == 0 {
            return output;
        }
        output.push_str(&rest[..size]);
        body = &rest[size + 2..];
    }
}
