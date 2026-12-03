use std::io::{BufRead, BufReader, Write};
use std::thread;

use super::*;

#[test]
fn listener_and_client_exchange_a_line() {
    let endpoint = test_endpoint();
    let listener = bind(&endpoint).unwrap();
    let server_endpoint = endpoint.clone();

    let server = thread::spawn(move || {
        let stream = listener.accept().unwrap();
        let mut reader = BufReader::new(stream);
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        assert_eq!(line, "ping\n");
        reader.get_mut().write_all(b"pong\n").unwrap();
        reader.get_mut().flush().unwrap();
    });

    let mut client = connect(&server_endpoint).unwrap();
    client.write_all(b"ping\n").unwrap();
    client.flush().unwrap();

    let mut response = String::new();
    BufReader::new(client).read_line(&mut response).unwrap();
    assert_eq!(response, "pong\n");

    server.join().unwrap();
    remove_endpoint(&endpoint);
}
