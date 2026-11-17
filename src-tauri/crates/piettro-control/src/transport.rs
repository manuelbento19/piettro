use std::fs;
use std::io;

use interprocess::local_socket::prelude::*;
use interprocess::local_socket::{GenericFilePath, ListenerOptions, Name, Stream};

pub use interprocess::local_socket::ListenerNonblockingMode;
pub use interprocess::local_socket::prelude::{LocalSocketListener, LocalSocketStream};
pub use interprocess::local_socket::traits::Listener;

use crate::endpoint::Endpoint;

fn ensure_supported(endpoint: &Endpoint) -> io::Result<()> {
    #[cfg(unix)]
    if matches!(endpoint, Endpoint::Pipe(_)) {
        return Err(io::Error::new(
            io::ErrorKind::Unsupported,
            "named pipes are not available on this platform",
        ));
    }

    #[cfg(windows)]
    if matches!(endpoint, Endpoint::Unix(_)) {
        return Err(io::Error::new(
            io::ErrorKind::Unsupported,
            "unix sockets are not available on this platform",
        ));
    }

    Ok(())
}

fn to_name(endpoint: &Endpoint) -> io::Result<Name<'static>> {
    endpoint
        .address()
        .to_fs_name::<GenericFilePath>()
        .map(Name::into_owned)
}

fn set_unix_mode(path: &std::path::Path) -> io::Result<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))
    }

    #[cfg(not(unix))]
    {
        let _ = path;
        Ok(())
    }
}

pub fn bind(endpoint: &Endpoint) -> io::Result<LocalSocketListener> {
    ensure_supported(endpoint)?;

    if let Endpoint::Unix(path) = endpoint {
        match fs::remove_file(path) {
            Ok(()) => {}
            Err(error) if error.kind() == io::ErrorKind::NotFound => {}
            Err(error) => return Err(error),
        }
    }

    let name = to_name(endpoint)?;

    #[cfg(unix)]
    {
        use interprocess::os::unix::local_socket::ListenerOptionsExt;

        let options = ListenerOptions::new().name(name.clone()).mode(0o600);
        match options.create_sync() {
            Ok(listener) => Ok(listener),
            Err(error) if error.kind() == io::ErrorKind::Unsupported => {
                let listener = ListenerOptions::new().name(name).create_sync()?;
                if let Endpoint::Unix(path) = endpoint
                    && let Err(error) = set_unix_mode(path)
                {
                    let _ = fs::remove_file(path);
                    return Err(error);
                }
                Ok(listener)
            }
            Err(error) => Err(error),
        }
    }

    #[cfg(not(unix))]
    {
        ListenerOptions::new().name(name).create_sync()
    }
}

pub fn connect(endpoint: &Endpoint) -> io::Result<LocalSocketStream> {
    ensure_supported(endpoint)?;
    Stream::connect(to_name(endpoint)?)
}

pub fn remove_endpoint(endpoint: &Endpoint) {
    if let Endpoint::Unix(path) = endpoint {
        let _ = fs::remove_file(path);
    }
}

#[cfg(test)]
pub(crate) fn test_endpoint() -> Endpoint {
    use std::sync::atomic::{AtomicUsize, Ordering};

    static NEXT_TEST: AtomicUsize = AtomicUsize::new(0);

    let id = NEXT_TEST.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();

    #[cfg(unix)]
    {
        Endpoint::unix(std::env::temp_dir().join(format!("piettro-control-{pid}-{id}.sock")))
    }

    #[cfg(windows)]
    {
        Endpoint::pipe(format!(r"\\.\pipe\piettro-control-{pid}-{id}"))
    }
}

#[cfg(test)]
mod tests {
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
}
