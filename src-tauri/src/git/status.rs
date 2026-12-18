use crate::domain::git::{GitFileChange, GitStatus};

fn status_entry(xy: &str, path: String, original_path: Option<String>) -> GitFileChange {
    let mut chars = xy.chars();
    let index = chars.next().unwrap_or('.');
    let work = chars.next().unwrap_or('.');
    GitFileChange {
        path,
        original_path,
        index_status: index.to_string(),
        worktree_status: work.to_string(),
        staged: index != '.' && index != ' ',
        unstaged: work != '.' && work != ' ',
        untracked: false,
        conflicted: false,
    }
}

pub(super) fn parse_status(output: &str, root: String) -> GitStatus {
    let mut branch = None;
    let mut detached = false;
    let mut upstream = None;
    let mut ahead = 0;
    let mut behind = 0;
    let mut files = Vec::new();

    let records: Vec<&str> = output.split('\0').collect();
    let mut index = 0;
    while index < records.len() {
        let record = records[index];
        index += 1;
        if record.is_empty() {
            continue;
        }
        if let Some(value) = record.strip_prefix("# branch.head ") {
            if value == "(detached)" {
                detached = true;
                branch = None;
            } else {
                branch = Some(value.to_string());
            }
        } else if let Some(value) = record.strip_prefix("# branch.upstream ") {
            upstream = Some(value.to_string());
        } else if let Some(value) = record.strip_prefix("# branch.ab ") {
            for token in value.split_whitespace() {
                if let Some(number) = token.strip_prefix('+') {
                    ahead = number.parse().unwrap_or(0);
                } else if let Some(number) = token.strip_prefix('-') {
                    behind = number.parse().unwrap_or(0);
                }
            }
        } else if record.starts_with("1 ") {
            let parts: Vec<&str> = record.splitn(9, ' ').collect();
            if parts.len() == 9 {
                files.push(status_entry(parts[1], parts[8].to_string(), None));
            }
        } else if record.starts_with("2 ") {
            let parts: Vec<&str> = record.splitn(10, ' ').collect();
            if parts.len() == 10 {
                let original = records.get(index).map(|value| value.to_string());
                if original.is_some() {
                    index += 1;
                }
                files.push(status_entry(parts[1], parts[9].to_string(), original));
            }
        } else if record.starts_with("u ") {
            let parts: Vec<&str> = record.splitn(11, ' ').collect();
            if parts.len() == 11 {
                let mut entry = status_entry(parts[1], parts[10].to_string(), None);
                entry.conflicted = true;
                entry.staged = false;
                entry.unstaged = true;
                files.push(entry);
            }
        } else if let Some(path) = record.strip_prefix("? ") {
            files.push(GitFileChange {
                path: path.to_string(),
                original_path: None,
                index_status: "?".into(),
                worktree_status: "?".into(),
                staged: false,
                unstaged: true,
                untracked: true,
                conflicted: false,
            });
        }
    }

    GitStatus {
        repository: true,
        root: Some(root),
        branch,
        detached,
        upstream,
        ahead,
        behind,
        files,
    }
}
