use std::ops::Deref;
use std::path::{Path, PathBuf};

pub struct TempDir {
    dir: tempfile::TempDir,
}

impl TempDir {
    pub fn new(label: &str) -> Self {
        Self::in_root(std::env::temp_dir(), label)
    }

    pub fn short(label: &str) -> Self {
        #[cfg(unix)]
        let root = PathBuf::from("/tmp");
        #[cfg(not(unix))]
        let root = std::env::temp_dir();
        Self::in_root(root, label)
    }

    fn in_root(root: PathBuf, label: &str) -> Self {
        let dir = tempfile::Builder::new()
            .prefix(&format!("piettro-{label}-"))
            .tempdir_in(root)
            .expect("create temp dir");
        Self { dir }
    }

    pub fn path(&self) -> &Path {
        self.dir.path()
    }
}

impl Deref for TempDir {
    type Target = Path;

    fn deref(&self) -> &Self::Target {
        self.path()
    }
}

impl AsRef<Path> for TempDir {
    fn as_ref(&self) -> &Path {
        self.path()
    }
}
