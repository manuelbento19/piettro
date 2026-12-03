//! Role ("responsibility") injection for agent sessions.
//!
//! A role is a short instruction set that focuses an agent on a particular job
//! (review, implementation, QA). The role is written into the workspace as files
//! the agent reads at startup, and the agent is started in that subdirectory so
//! it picks them up automatically:
//!
//! ```text
//! <workspace>/.piettro/agents/<slug>/AGENTS.md   (and CLAUDE.md always)
//! <workspace>/.piettro/agents/<slug>/role.json   (portable manifest, when a role exists)
//! ```
//!
//! The slug is derived from the role name and can never contain a path separator
//! or `..`, so a role can never escape the workspace (path-traversal safe).

use std::path::{Path, PathBuf};

use piettro_control::capability_brief;
use serde::{Deserialize, Serialize};

use crate::errors::{AppError, AppResult};

/// Directory (relative to the workspace) that holds generated role files.
pub const ROLE_ROOT: &str = ".piettro";
/// Longest accepted role name, in characters.
pub const MAX_NAME: usize = 60;
/// Longest accepted instructions block, in bytes.
pub const MAX_INSTRUCTIONS: usize = 8_000;

/// An optional role that focuses an agent on a specific responsibility.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoleSpec {
    /// Short role label, e.g. "Reviewer" or "Coder".
    #[serde(default)]
    pub name: String,
    /// The instructions injected when the agent starts.
    #[serde(default)]
    pub instructions: String,
}

/// Turn a free-form role name into a safe directory name.
///
/// Only `[a-z0-9-]` survives; every other character becomes a single dash. The
/// result can never contain a path separator, `..`, or a leading dot, so it
/// cannot escape [`ROLE_ROOT`].
pub fn slug(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    let mut last_was_dash = true; // suppresses a leading dash
    for ch in name.chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            last_was_dash = false;
        } else if !last_was_dash {
            out.push('-');
            last_was_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    let truncated: String = trimmed.chars().take(40).collect();
    let truncated = truncated.trim_matches('-');
    if truncated.is_empty() {
        "default".to_string()
    } else {
        truncated.to_string()
    }
}

/// Validate a role's size. Called before any file is written.
pub fn validate(role: &RoleSpec) -> AppResult<()> {
    if role.name.chars().count() > MAX_NAME {
        return Err(AppError::InvalidInput(format!(
            "role name is too long (max {MAX_NAME} characters)"
        )));
    }
    if role.instructions.trim().is_empty() {
        return Err(AppError::InvalidInput(
            "role has no instructions".to_string(),
        ));
    }
    if role.instructions.len() > MAX_INSTRUCTIONS {
        return Err(AppError::InvalidInput(format!(
            "role instructions are too long (max {MAX_INSTRUCTIONS} bytes)"
        )));
    }
    Ok(())
}

/// The markdown document the agent reads at startup.
fn document(role: &RoleSpec) -> String {
    let name = role.name.trim();
    let name = if name.is_empty() { "Custom role" } else { name };
    format!("# Role: {name}\n\n{}\n", role.instructions.trim())
}

fn workspace_context(workspace: &Path, workspace_id: Option<&str>) -> String {
    let mut context = format!("Workspace root: {}\n", workspace.display());
    if let Some(id) = workspace_id.filter(|id| !id.trim().is_empty()) {
        let id = id.trim();
        context.push_str(&format!("Workspace id: {id}\n"));
        context.push_str(&format!(
            "Always pass this id to the CLI, for example: \"$PIETTRO_CLI\" \"{id}\" nodes.\n"
        ));
    }
    context.push('\n');
    context
}

/// Write the role and capability files under `workspace` and return the
/// directory to run in. The brief is always injected so every agent knows how to
/// use the control channel, even when no role was configured.
pub fn prepare(
    workspace: &Path,
    role: Option<&RoleSpec>,
    workspace_id: Option<&str>,
) -> AppResult<PathBuf> {
    if let Some(role) = role {
        validate(role)?;
    }

    let dir = workspace.join(ROLE_ROOT).join("agents").join(
        role.map(|role| slug(&role.name))
            .unwrap_or_else(|| "default".into()),
    );
    std::fs::create_dir_all(&dir)?;

    let mut document = role.map(document).unwrap_or_default();
    if !document.is_empty() {
        document.push('\n');
    }
    document.push_str(&workspace_context(workspace, workspace_id));
    document.push_str(&capability_brief());
    document.push('\n');
    std::fs::write(dir.join("AGENTS.md"), &document)?;
    std::fs::write(dir.join("CLAUDE.md"), &document)?;

    if let Some(role) = role {
        let manifest = serde_json::json!({
            "name": role.name.trim(),
            "prompt": role.instructions.trim(),
        });
        let manifest = serde_json::to_vec_pretty(&manifest)?;
        std::fs::write(dir.join("role.json"), manifest)?;
    }

    Ok(dir)
}

#[cfg(test)]
#[path = "../__tests__/terminal_role.rs"]
mod tests;
