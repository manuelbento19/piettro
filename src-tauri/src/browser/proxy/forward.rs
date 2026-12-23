use std::convert::Infallible;
use std::sync::Arc;

use futures_util::TryStreamExt;
use http_body_util::combinators::UnsyncBoxBody;
use http_body_util::{BodyExt, BodyStream, Full, StreamBody};
use hyper::body::{Bytes, Frame, Incoming};
use hyper::header::{self, HeaderMap, HeaderValue};
use hyper::{Request, Response, StatusCode};

use super::preview_url_with;
use super::rewrite::{
    escape_html, rewrite_redirect, rewrite_set_cookie, rewrite_url_prefix, sanitize_csp,
};

type BoxError = Box<dyn std::error::Error + Send + Sync>;
type ProxyBody = UnsyncBoxBody<Bytes, BoxError>;

pub(super) struct ProxyState {
    pub(super) target_origin: String,
    pub(super) proxy_origin: String,
    pub(super) tls_root: Option<Vec<u8>>,
    pub(super) client: reqwest::Client,
}

pub(super) async fn proxy_request(
    mut request: Request<Incoming>,
    state: Arc<ProxyState>,
) -> Result<Response<ProxyBody>, Infallible> {
    let websocket = request
        .headers()
        .get(header::UPGRADE)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value.eq_ignore_ascii_case("websocket"));
    let client_upgrade = websocket.then(|| hyper::upgrade::on(&mut request));
    let upstream = match forward_request(request, &state, websocket).await {
        Ok(response) => response,
        Err(response) => return Ok(response),
    };
    let status = upstream.status();
    let is_upgrade = websocket && status == StatusCode::SWITCHING_PROTOCOLS;
    let resolve_redirect = |location: &str| preview_url_with(location, state.tls_root.clone()).ok();
    let headers = response_headers(upstream.headers(), &state, &resolve_redirect, is_upgrade);

    if is_upgrade {
        return Ok(upgrade_response(upstream, status, headers, client_upgrade).await);
    }
    Ok(build_response(status, headers, stream_body(upstream)))
}

async fn forward_request(
    request: Request<Incoming>,
    state: &ProxyState,
    websocket: bool,
) -> Result<reqwest::Response, Response<ProxyBody>> {
    let path = request
        .uri()
        .path_and_query()
        .map(|path| path.as_str())
        .filter(|path| path.starts_with('/'))
        .unwrap_or("/");
    let has_body = request.headers().contains_key(header::TRANSFER_ENCODING)
        || request
            .headers()
            .get(header::CONTENT_LENGTH)
            .is_some_and(|value| value.as_bytes() != b"0");
    let headers = request_headers(request.headers(), state, websocket);

    let mut builder = state
        .client
        .request(
            request.method().clone(),
            format!("{}{path}", state.target_origin),
        )
        .headers(headers);
    if !websocket {
        builder = builder.header(header::CONNECTION, "close");
    }
    if has_body {
        let body = BodyStream::new(request.into_body())
            .map_ok(|frame| frame.into_data().unwrap_or_default());
        builder = builder.body(reqwest::Body::wrap_stream(body));
    }

    builder.send().await.map_err(|error| {
        log::debug!("browser proxy upstream request failed: {error}");
        let message = format!(
            "Could not reach {} from the browser preview.",
            state.target_origin
        );
        error_response(StatusCode::BAD_GATEWAY, &message)
    })
}

async fn upgrade_response(
    upstream: reqwest::Response,
    status: StatusCode,
    headers: HeaderMap,
    client_upgrade: Option<hyper::upgrade::OnUpgrade>,
) -> Response<ProxyBody> {
    let upstream_upgrade = match upstream.upgrade().await {
        Ok(upgrade) => upgrade,
        Err(error) => {
            log::debug!("browser proxy upstream upgrade failed: {error}");
            return error_response(
                StatusCode::BAD_GATEWAY,
                "Could not upgrade the browser preview connection.",
            );
        }
    };
    if let Some(client_upgrade) = client_upgrade {
        tokio::spawn(relay_upgrade(client_upgrade, upstream_upgrade));
    }
    build_response(status, headers, bytes_body(Vec::new()))
}

async fn relay_upgrade(client_upgrade: hyper::upgrade::OnUpgrade, mut upstream: reqwest::Upgraded) {
    match client_upgrade.await {
        Ok(client) => {
            let mut client = hyper_util::rt::TokioIo::new(client);
            if let Err(error) = tokio::io::copy_bidirectional(&mut client, &mut upstream).await {
                log::debug!("browser proxy upgrade relay failed: {error}");
            }
        }
        Err(error) => log::debug!("browser proxy client upgrade failed: {error}"),
    }
}

fn request_headers(headers: &HeaderMap, state: &ProxyState, websocket: bool) -> HeaderMap {
    headers
        .iter()
        .filter_map(|(name, value)| {
            let lower = name.as_str();
            if matches!(
                lower,
                "host"
                    | "keep-alive"
                    | "proxy-connection"
                    | "proxy-authorization"
                    | "expect"
                    | "transfer-encoding"
            ) || (lower == "connection" && !websocket)
            {
                return None;
            }
            let value = if matches!(lower, "origin" | "referer") {
                value
                    .to_str()
                    .ok()
                    .map(|text| {
                        let rewritten = if lower == "origin"
                            && text.eq_ignore_ascii_case(&state.proxy_origin)
                        {
                            state.target_origin.clone()
                        } else {
                            rewrite_url_prefix(text, &state.proxy_origin, &state.target_origin)
                        };
                        HeaderValue::from_str(&rewritten).unwrap_or_else(|_| value.clone())
                    })
                    .unwrap_or_else(|| value.clone())
            } else {
                value.clone()
            };
            Some((name.clone(), value))
        })
        .collect()
}

fn response_headers(
    headers: &HeaderMap,
    state: &ProxyState,
    resolve_redirect: &impl Fn(&str) -> Option<String>,
    keep_upgrade: bool,
) -> HeaderMap {
    let mut outgoing: HeaderMap = headers
        .iter()
        .filter_map(|(name, value)| {
            let lower = name.as_str();
            if matches!(lower, "x-frame-options" | "keep-alive" | "proxy-connection")
                || (lower == "connection" && !keep_upgrade)
            {
                return None;
            }
            let value = match lower {
                "content-security-policy" => {
                    HeaderValue::from_str(&sanitize_csp(value.to_str().ok()?)?).ok()?
                }
                "location" => value
                    .to_str()
                    .ok()
                    .map(|text| {
                        rewrite_redirect(
                            text,
                            &state.target_origin,
                            &state.proxy_origin,
                            resolve_redirect,
                        )
                    })
                    .and_then(|text| HeaderValue::from_str(&text).ok())
                    .unwrap_or_else(|| value.clone()),
                "set-cookie" => value
                    .to_str()
                    .ok()
                    .map(rewrite_set_cookie)
                    .and_then(|text| HeaderValue::from_str(&text).ok())
                    .unwrap_or_else(|| value.clone()),
                _ => value.clone(),
            };
            Some((name.clone(), value))
        })
        .collect();
    if keep_upgrade {
        if !outgoing.contains_key(header::CONNECTION) {
            outgoing.insert(header::CONNECTION, HeaderValue::from_static("Upgrade"));
        }
        if !outgoing.contains_key(header::UPGRADE) {
            outgoing.insert(header::UPGRADE, HeaderValue::from_static("websocket"));
        }
    } else {
        outgoing.insert(header::CONNECTION, HeaderValue::from_static("close"));
    }
    outgoing
}

fn build_response(status: StatusCode, headers: HeaderMap, body: ProxyBody) -> Response<ProxyBody> {
    let mut response = Response::new(body);
    *response.status_mut() = status;
    *response.headers_mut() = headers;
    response
}

fn bytes_body(data: impl Into<Bytes>) -> ProxyBody {
    UnsyncBoxBody::new(Full::new(data.into()).map_err(|never| -> BoxError { match never {} }))
}

fn stream_body(response: reqwest::Response) -> ProxyBody {
    let stream = response
        .bytes_stream()
        .map_ok(Frame::data)
        .map_err(|error| -> BoxError { Box::new(error) });
    UnsyncBoxBody::new(StreamBody::new(stream))
}

fn error_response(status: StatusCode, message: &str) -> Response<ProxyBody> {
    let status_label = format!(
        "{} {}",
        status.as_u16(),
        status.canonical_reason().unwrap_or("")
    );
    let status_label = escape_html(&status_label);
    let message = escape_html(message);
    let body = format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Browser preview</title></head><body style=\"font-family:system-ui,sans-serif;padding:24px;color:#111\"><h2>{status_label}</h2><p>{message}</p></body></html>"
    );
    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("text/html; charset=utf-8"),
    );
    headers.insert(header::CONNECTION, HeaderValue::from_static("close"));
    build_response(status, headers, bytes_body(body.into_bytes()))
}
