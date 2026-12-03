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
#[path = "__tests__/transport.rs"]
mod tests;
