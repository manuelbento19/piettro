use super::super::preview_url;
use super::support::authority_from_url;

#[test]
fn preview_url_rewrites_http_https_and_rejects_bad_urls() {
    let https = preview_url(" https://example.com/app?x=1#top ").expect("https preview");
    assert!(https.starts_with("http://127.0.0.1:"));
    assert!(https.ends_with("/app?x=1#top"));
    let https_root = preview_url("https://example.com").expect("https root preview");
    assert!(https_root.ends_with('/'));
    assert_eq!(authority_from_url(&https), authority_from_url(&https_root));

    let http = preview_url("http://example.com/app").expect("http preview");
    assert!(http.starts_with("http://127.0.0.1:"));
    assert!(http.ends_with("/app"));
    assert_eq!(
        preview_url(" file:///tmp/index.html ").expect("file passthrough"),
        "file:///tmp/index.html"
    );

    for scheme in ["http", "https"] {
        for suffix in [
            "",
            "user@localhost:3000",
            "localhost:",
            "localhost:abc",
            "localhost:0",
            "localhost:3000:4000",
        ] {
            let invalid = if suffix.is_empty() {
                format!("{scheme}://")
            } else {
                format!("{scheme}://{suffix}")
            };
            assert!(
                preview_url(&invalid).is_err(),
                "{invalid} should be rejected"
            );
        }
    }
}
