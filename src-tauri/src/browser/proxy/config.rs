use super::preview_url_with;

#[derive(Clone)]
pub(super) struct ProxyConfig {
    target_origin: String,
    proxy_origin: String,
    tls_root: Option<Vec<u8>>,
}

impl ProxyConfig {
    pub(super) fn new(target_origin: String, proxy_port: u16, tls_root: Option<Vec<u8>>) -> Self {
        Self {
            target_origin,
            proxy_origin: format!("http://127.0.0.1:{proxy_port}"),
            tls_root,
        }
    }

    pub(super) fn target_origin(&self) -> &str {
        &self.target_origin
    }

    pub(super) fn proxy_origin(&self) -> &str {
        &self.proxy_origin
    }

    pub(super) fn resolve_redirect(&self, location: &str) -> Option<String> {
        preview_url_with(location, self.tls_root.clone()).ok()
    }
}
