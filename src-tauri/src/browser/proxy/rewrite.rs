use cookie::Cookie;

pub(super) fn has_http_scheme(value: &str) -> bool {
    let Some((scheme, _)) = value.split_once("://") else {
        return false;
    };
    scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https")
}

pub(super) fn sanitize_csp(value: &str) -> Option<String> {
    let policies = value
        .split(',')
        .filter_map(|policy| {
            let directives = policy
                .split(';')
                .map(str::trim)
                .filter(|directive| {
                    let lower = directive.to_ascii_lowercase();
                    !directive.is_empty()
                        && !lower.starts_with("frame-ancestors")
                        && lower != "upgrade-insecure-requests"
                        && lower != "block-all-mixed-content"
                })
                .collect::<Vec<_>>();
            (!directives.is_empty()).then(|| directives.join("; "))
        })
        .collect::<Vec<_>>();
    (!policies.is_empty()).then(|| policies.join(", "))
}

pub(super) fn rewrite_redirect(
    value: &str,
    target_origin: &str,
    proxy_origin: &str,
    resolve_redirect: &impl Fn(&str) -> Option<String>,
) -> String {
    let (scheme, target_authority) = target_origin
        .split_once("://")
        .unwrap_or(("http", target_origin));
    let relative = format!("//{target_authority}");
    if let Some(rest) = value.strip_prefix(&relative)
        && (rest.is_empty() || rest.starts_with(['/', '?', '#']))
    {
        return format!("{proxy_origin}{rest}");
    }
    let rewritten = rewrite_url_prefix(value, target_origin, proxy_origin);
    if rewritten != value {
        return rewritten;
    }
    let candidate = if value.starts_with("//") {
        format!("{scheme}:{value}")
    } else if has_http_scheme(value) {
        value.to_string()
    } else {
        return value.to_string();
    };
    resolve_redirect(&candidate).unwrap_or_else(|| value.to_string())
}

pub(super) fn rewrite_url_prefix(value: &str, from: &str, to: &str) -> String {
    let Some(rest) = value.strip_prefix(from) else {
        return value.to_string();
    };
    if rest.is_empty() || rest.starts_with(['/', '?', '#']) {
        format!("{to}{rest}")
    } else {
        value.to_string()
    }
}

pub(super) fn rewrite_set_cookie(value: &str) -> String {
    match Cookie::parse(value) {
        Ok(mut cookie) => {
            cookie.unset_domain();
            cookie.to_string()
        }
        Err(_) => value
            .split(';')
            .map(str::trim)
            .filter(|part| !part.is_empty() && !part.to_ascii_lowercase().starts_with("domain="))
            .collect::<Vec<_>>()
            .join("; "),
    }
}

pub(super) fn escape_html(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}
