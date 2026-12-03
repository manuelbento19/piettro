use super::*;

#[test]
fn parses_and_formats_unix_endpoints() {
    let endpoint: Endpoint = "unix:/tmp/piettro.sock".parse().unwrap();
    assert_eq!(endpoint, Endpoint::unix("/tmp/piettro.sock"));
    assert_eq!(endpoint.to_string(), "unix:/tmp/piettro.sock");
}

#[test]
fn parses_and_formats_pipe_endpoints() {
    let endpoint: Endpoint = r"pipe:\\.\pipe\piettro-test".parse().unwrap();
    assert_eq!(endpoint, Endpoint::pipe(r"\\.\pipe\piettro-test"));
    assert_eq!(endpoint.to_string(), r"pipe:\\.\pipe\piettro-test");
}

#[test]
fn rejects_invalid_endpoints() {
    assert_eq!("".parse::<Endpoint>().unwrap_err(), EndpointError::Empty);
    assert_eq!(
        "tcp:127.0.0.1:9".parse::<Endpoint>().unwrap_err(),
        EndpointError::UnsupportedScheme
    );
    assert_eq!(
        "unix:".parse::<Endpoint>().unwrap_err(),
        EndpointError::MissingAddress
    );
}
