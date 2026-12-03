use super::*;

#[cfg(unix)]
#[test]
fn resolve_finds_an_absolute_path_for_a_system_binary() {
    let resolved = resolve("sh").expect("sh should resolve");
    assert!(resolved.is_absolute());
}

#[test]
fn resolve_returns_none_for_a_missing_binary() {
    assert!(resolve("definitely-not-a-real-binary-xyz").is_none());
}

#[test]
fn augment_keeps_every_base_path_entry() {
    let base = std::env::var("PATH").unwrap_or_default();
    let augmented = augment(&base);
    let entries: Vec<PathBuf> = std::env::split_paths(&augmented).collect();
    for dir in std::env::split_paths(&base) {
        assert!(entries.contains(&dir), "missing {dir:?}");
    }
}

#[test]
fn prepend_binary_dir_puts_the_cli_directory_first() {
    let base = std::env::join_paths([PathBuf::from("usr"), PathBuf::from("bin")])
        .unwrap()
        .to_string_lossy()
        .into_owned();
    let cli = Path::new("cli").join("piettro");

    let path = prepend_binary_dir(&cli, &base);
    let entries: Vec<PathBuf> = std::env::split_paths(&path).collect();
    assert_eq!(entries.first(), Some(&PathBuf::from("cli")));
    assert!(entries.contains(&PathBuf::from("usr")));
    assert!(entries.contains(&PathBuf::from("bin")));
}

#[cfg(unix)]
#[test]
fn parse_marked_path_ignores_profile_noise_around_the_markers() {
    let stdout = format!("Saving session...\n{PATH_BEGIN}/usr/bin:/bin{PATH_END}\nRestored.\n");
    assert_eq!(
        parse_marked_path(&stdout),
        vec![PathBuf::from("/usr/bin"), PathBuf::from("/bin")]
    );
}

#[cfg(unix)]
#[test]
fn parse_marked_path_without_markers_is_empty() {
    assert!(parse_marked_path("no markers here").is_empty());
}

#[cfg(unix)]
#[test]
fn split_existing_dirs_drops_relative_and_missing_entries() {
    assert_eq!(
        split_existing_dirs("/usr/bin:relative:/nope/xyz/bin"),
        vec![PathBuf::from("/usr/bin")]
    );
}
