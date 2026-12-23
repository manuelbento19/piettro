use hyper::header::{self, HeaderMap, HeaderName, HeaderValue};

use super::config::ProxyConfig;
use super::rewrite::{rewrite_redirect, rewrite_set_cookie, rewrite_url_prefix, sanitize_csp};

const KEEP_ALIVE: &str = "keep-alive";
const PROXY_CONNECTION: &str = "proxy-connection";

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum RequestAction {
    Keep,
    Strip,
    RewriteUrl,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum ResponseAction {
    Keep,
    Strip,
    SanitizeCsp,
    RewriteLocation,
    RewriteCookie,
}

fn request_action(name: &HeaderName, websocket: bool) -> RequestAction {
    if name == header::HOST
        || name.as_str() == KEEP_ALIVE
        || name == header::PROXY_AUTHORIZATION
        || name == header::EXPECT
        || name == header::TRANSFER_ENCODING
        || name.as_str() == PROXY_CONNECTION
        || (!websocket && name == header::CONNECTION)
    {
        RequestAction::Strip
    } else if name == header::ORIGIN || name == header::REFERER {
        RequestAction::RewriteUrl
    } else {
        RequestAction::Keep
    }
}

fn response_action(name: &HeaderName, keep_upgrade: bool) -> ResponseAction {
    if name == header::X_FRAME_OPTIONS
        || name.as_str() == KEEP_ALIVE
        || name.as_str() == PROXY_CONNECTION
        || (!keep_upgrade && name == header::CONNECTION)
    {
        ResponseAction::Strip
    } else if name == header::CONTENT_SECURITY_POLICY {
        ResponseAction::SanitizeCsp
    } else if name == header::LOCATION {
        ResponseAction::RewriteLocation
    } else if name == header::SET_COOKIE {
        ResponseAction::RewriteCookie
    } else {
        ResponseAction::Keep
    }
}

fn rewrite_request_url(
    name: &HeaderName,
    value: &HeaderValue,
    config: &ProxyConfig,
) -> HeaderValue {
    let Some(text) = value.to_str().ok() else {
        return value.clone();
    };
    let rewritten = if name == header::ORIGIN && text.eq_ignore_ascii_case(config.proxy_origin()) {
        config.target_origin().to_string()
    } else {
        rewrite_url_prefix(text, config.proxy_origin(), config.target_origin())
    };
    HeaderValue::from_str(&rewritten).unwrap_or_else(|_| value.clone())
}

fn rewrite_location(value: &HeaderValue, config: &ProxyConfig) -> HeaderValue {
    let Some(text) = value.to_str().ok() else {
        return value.clone();
    };
    let rewritten = rewrite_redirect(
        text,
        config.target_origin(),
        config.proxy_origin(),
        &|location| config.resolve_redirect(location),
    );
    HeaderValue::from_str(&rewritten).unwrap_or_else(|_| value.clone())
}

fn rewrite_cookie(value: &HeaderValue) -> HeaderValue {
    value
        .to_str()
        .ok()
        .map(rewrite_set_cookie)
        .and_then(|text| HeaderValue::from_str(&text).ok())
        .unwrap_or_else(|| value.clone())
}

fn rewrite_csp(value: &HeaderValue) -> Option<HeaderValue> {
    let sanitized = sanitize_csp(value.to_str().ok()?)?;
    HeaderValue::from_str(&sanitized).ok()
}

pub(super) fn request_headers(
    headers: &HeaderMap,
    config: &ProxyConfig,
    websocket: bool,
) -> HeaderMap {
    headers
        .iter()
        .filter_map(|(name, value)| match request_action(name, websocket) {
            RequestAction::Keep => Some((name.clone(), value.clone())),
            RequestAction::Strip => None,
            RequestAction::RewriteUrl => {
                Some((name.clone(), rewrite_request_url(name, value, config)))
            }
        })
        .collect()
}

pub(super) fn response_headers(
    headers: &HeaderMap,
    config: &ProxyConfig,
    keep_upgrade: bool,
) -> HeaderMap {
    let mut outgoing: HeaderMap = headers
        .iter()
        .filter_map(|(name, value)| match response_action(name, keep_upgrade) {
            ResponseAction::Keep => Some((name.clone(), value.clone())),
            ResponseAction::Strip => None,
            ResponseAction::SanitizeCsp => rewrite_csp(value).map(|value| (name.clone(), value)),
            ResponseAction::RewriteLocation => {
                Some((name.clone(), rewrite_location(value, config)))
            }
            ResponseAction::RewriteCookie => Some((name.clone(), rewrite_cookie(value))),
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
