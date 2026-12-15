use super::*;

#[test]
fn trims_a_name() {
    assert_eq!(validate_name("  Reviewer  ").unwrap(), "Reviewer");
}

#[test]
fn rejects_an_empty_name() {
    assert_eq!(validate_name("   ").unwrap_err().code(), "invalid_input");
}

#[test]
fn rejects_an_oversized_name() {
    let long = "n".repeat(MAX_NAME_LEN + 1);
    assert_eq!(validate_name(&long).unwrap_err().code(), "invalid_input");
}

#[test]
fn trims_content() {
    assert_eq!(
        validate_content("  Review every diff.  ").unwrap(),
        "Review every diff."
    );
}

#[test]
fn rejects_empty_content() {
    assert_eq!(validate_content("   ").unwrap_err().code(), "invalid_input");
}

#[test]
fn counts_content_limit_in_bytes() {
    let at_limit = "a".repeat(MAX_CONTENT_BYTES);
    assert!(validate_content(&at_limit).is_ok());

    let over_limit = "a".repeat(MAX_CONTENT_BYTES + 1);
    assert_eq!(
        validate_content(&over_limit).unwrap_err().code(),
        "invalid_input"
    );

    let multibyte = "é".repeat(MAX_CONTENT_BYTES / 2 + 1);
    assert_eq!(
        validate_content(&multibyte).unwrap_err().code(),
        "invalid_input"
    );
}
