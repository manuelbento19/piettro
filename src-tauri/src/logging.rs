use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::path::Path;
use std::sync::{Mutex, OnceLock};

use log::{LevelFilter, Log, Metadata, Record};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

static LOGGER: FileLogger = FileLogger;
static SINK: OnceLock<Mutex<File>> = OnceLock::new();
static SECRETS: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

struct FileLogger;

impl Log for FileLogger {
    fn enabled(&self, metadata: &Metadata) -> bool {
        metadata.level() <= log::max_level()
    }

    fn log(&self, record: &Record) {
        if !self.enabled(record.metadata()) {
            return;
        }

        let timestamp = OffsetDateTime::now_utc()
            .format(&Rfc3339)
            .unwrap_or_else(|_| "unknown-time".into());
        let message = redact(&record.args().to_string());
        let line = format!("{timestamp} {:<5} {message}\n", record.level());

        if let Some(sink) = SINK.get()
            && let Ok(mut file) = sink.lock()
        {
            let _ = file.write_all(line.as_bytes());
            let _ = file.flush();
            return;
        }

        let _ = io::stderr().write_all(line.as_bytes());
    }

    fn flush(&self) {}
}

pub fn init(data_dir: &Path) -> io::Result<()> {
    let file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(data_dir.join("piettro.log"))?;
    let _ = SINK.set(Mutex::new(file));
    log::set_logger(&LOGGER).map_err(|error| io::Error::other(error.to_string()))?;
    log::set_max_level(if cfg!(debug_assertions) {
        LevelFilter::Debug
    } else {
        LevelFilter::Info
    });
    Ok(())
}

pub fn register_secret(secret: &str) {
    if secret.len() < 8 {
        return;
    }

    let secrets = SECRETS.get_or_init(|| Mutex::new(Vec::new()));
    let Ok(mut secrets) = secrets.lock() else {
        return;
    };
    if !secrets.iter().any(|known| known == secret) {
        secrets.push(secret.to_owned());
        secrets.sort_by_key(|known| std::cmp::Reverse(known.len()));
    }
}

fn redact(input: &str) -> String {
    let Some(secrets) = SECRETS.get() else {
        return input.to_owned();
    };
    let Ok(secrets) = secrets.lock() else {
        return input.to_owned();
    };

    let mut output = input.to_owned();
    for secret in secrets.iter() {
        output = output.replace(secret, "[REDACTED]");
    }
    output
}

#[cfg(test)]
mod tests {
    use super::redact;

    #[test]
    fn redacts_registered_secrets() {
        super::register_secret("super-secret-token");
        super::register_secret("another-secret-value");
        let message = redact("token=super-secret-token other=another-secret-value");
        assert_eq!(message, "token=[REDACTED] other=[REDACTED]");
    }
}
