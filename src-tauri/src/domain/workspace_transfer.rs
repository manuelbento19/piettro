use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::domain::agent_preset::{self, AgentLaunchConfig};
use crate::domain::canvas;
use crate::domain::edge::CanvasEdge;
use crate::domain::node::CanvasNode;
use crate::domain::prompt;
use crate::domain::validation::validate_id;
use crate::domain::workspace::{WorkspaceColor, WorkspaceIcon};
use crate::errors::{AppError, AppResult};

/// Identifier stored in the `format` field of every `.piettro` file.
pub const FORMAT: &str = "piettro-workspace";
/// Current schema version of the `.piettro` file format.
pub const VERSION: u32 = 1;
/// Upper bound for a workspace file, to keep a hostile file from exhausting memory.
pub const MAX_FILE_BYTES: usize = 10 * 1024 * 1024;
/// Maximum workspace name length, in characters.
pub const MAX_NAME_LEN: usize = 200;

/// A portable snapshot of a single workspace, its canvas and the presets and
/// prompts its nodes reference.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFile {
    pub format: String,
    pub version: u32,
    #[serde(default)]
    pub exported_at: String,
    #[serde(default)]
    pub app_version: String,
    pub workspace: WorkspaceFileWorkspace,
    pub canvas: WorkspaceFileCanvas,
    #[serde(default)]
    pub presets: Vec<WorkspaceFilePreset>,
    #[serde(default)]
    pub prompts: Vec<WorkspaceFilePrompt>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileWorkspace {
    pub name: String,
    #[serde(default)]
    pub icon: Option<WorkspaceIcon>,
    #[serde(default)]
    pub color: Option<WorkspaceColor>,
    #[serde(default)]
    pub project_path: String,
    #[serde(default)]
    pub viewport: WorkspaceFileViewport,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileViewport {
    #[serde(default)]
    pub x: f64,
    #[serde(default)]
    pub y: f64,
    #[serde(default = "default_zoom")]
    pub zoom: f64,
}

impl Default for WorkspaceFileViewport {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            zoom: default_zoom(),
        }
    }
}

fn default_zoom() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileCanvas {
    #[serde(default)]
    pub nodes: Vec<CanvasNode>,
    #[serde(default)]
    pub edges: Vec<CanvasEdge>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFilePreset {
    pub id: String,
    pub name: String,
    pub provider: String,
    #[serde(default)]
    pub config: AgentLaunchConfig,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFilePrompt {
    pub id: String,
    pub name: String,
    pub content: String,
}

/// Metadata shown by the import dialog before the user picks a project folder.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileSummary {
    pub name: String,
    pub icon: Option<WorkspaceIcon>,
    pub color: Option<WorkspaceColor>,
    pub project_path: String,
    pub exported_at: String,
    pub app_version: String,
    pub counts: WorkspaceFileCounts,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFileCounts {
    pub nodes: usize,
    pub notes: usize,
    pub agents: usize,
    pub terminals: usize,
    pub browsers: usize,
    pub edges: usize,
    pub presets: usize,
    pub prompts: usize,
}

pub fn validate_workspace_name(name: &str) -> AppResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(AppError::InvalidInput("workspace name is required".into()));
    }
    if trimmed.chars().count() > MAX_NAME_LEN {
        return Err(AppError::InvalidInput(format!(
            "workspace name must be at most {MAX_NAME_LEN} characters"
        )));
    }
    Ok(trimmed.to_string())
}

/// Validate a `.piettro` document as untrusted input before it touches the database.
pub fn validate(file: &WorkspaceFile) -> AppResult<()> {
    if file.format != FORMAT {
        return Err(AppError::InvalidInput(format!(
            "not a piettro workspace file (format '{}')",
            file.format
        )));
    }
    if file.version != VERSION {
        return Err(AppError::InvalidInput(format!(
            "unsupported piettro workspace version {}; this app supports version {VERSION}",
            file.version
        )));
    }

    validate_workspace_name(&file.workspace.name)?;
    let viewport = &file.workspace.viewport;
    if !viewport.x.is_finite() || !viewport.y.is_finite() {
        return Err(AppError::InvalidInput(
            "workspace viewport must be finite".into(),
        ));
    }
    if !viewport.zoom.is_finite() || viewport.zoom <= 0.0 {
        return Err(AppError::InvalidInput(
            "workspace viewport zoom must be a positive number".into(),
        ));
    }

    canvas::validate(&file.canvas.nodes, &file.canvas.edges)?;

    let mut preset_ids: HashSet<&str> = HashSet::with_capacity(file.presets.len());
    for preset in &file.presets {
        validate_id(&preset.id, "preset id")?;
        if !preset_ids.insert(preset.id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "duplicate preset id '{}'",
                preset.id
            )));
        }
        agent_preset::validate_name(&preset.name)?;
        agent_preset::validate_provider(&preset.provider)?;
        agent_preset::validate_config(&preset.config)?;
    }

    let mut prompt_ids: HashSet<&str> = HashSet::with_capacity(file.prompts.len());
    for prompt_entry in &file.prompts {
        validate_id(&prompt_entry.id, "prompt id")?;
        if !prompt_ids.insert(prompt_entry.id.as_str()) {
            return Err(AppError::InvalidInput(format!(
                "duplicate prompt id '{}'",
                prompt_entry.id
            )));
        }
        prompt::validate_name(&prompt_entry.name)?;
        prompt::validate_content(&prompt_entry.content)?;
    }

    Ok(())
}

/// Collect the preset ids referenced by a canvas node's `data`.
pub fn referenced_preset_ids(node: &CanvasNode) -> Option<&str> {
    node.data.get("presetId").and_then(Value::as_str)
}

/// Collect the prompt ids referenced by a canvas node's `data`.
pub fn referenced_prompt_ids(node: &CanvasNode) -> Vec<&str> {
    node.data
        .get("promptIds")
        .and_then(Value::as_array)
        .map(|ids| ids.iter().filter_map(Value::as_str).collect())
        .unwrap_or_default()
}

/// Rewrite `presetId` and `promptIds` inside a node's `data` using the import
/// id maps. References that have no mapping are dropped.
pub fn remap_node_data(
    data: &mut Value,
    preset_map: &HashMap<String, String>,
    prompt_map: &HashMap<String, String>,
) {
    let Some(object) = data.as_object_mut() else {
        return;
    };

    if let Some(Value::String(id)) = object.get("presetId").cloned() {
        match preset_map.get(&id) {
            Some(mapped) => {
                object.insert("presetId".into(), Value::String(mapped.clone()));
            }
            None => {
                object.remove("presetId");
            }
        }
    }

    if let Some(Value::Array(ids)) = object.get("promptIds").cloned() {
        let mapped: Vec<Value> = ids
            .iter()
            .filter_map(Value::as_str)
            .filter_map(|id| prompt_map.get(id))
            .map(|mapped| Value::String(mapped.clone()))
            .collect();
        object.insert("promptIds".into(), Value::Array(mapped));
    }
}

pub fn summary(file: &WorkspaceFile) -> WorkspaceFileSummary {
    let mut counts = WorkspaceFileCounts {
        nodes: file.canvas.nodes.len(),
        edges: file.canvas.edges.len(),
        presets: file.presets.len(),
        prompts: file.prompts.len(),
        ..WorkspaceFileCounts::default()
    };
    for node in &file.canvas.nodes {
        match node.kind.as_str() {
            "note" => counts.notes += 1,
            "agent" => counts.agents += 1,
            "terminal" => counts.terminals += 1,
            "browser" => counts.browsers += 1,
            _ => {}
        }
    }

    WorkspaceFileSummary {
        name: file.workspace.name.trim().to_string(),
        icon: file.workspace.icon,
        color: file.workspace.color,
        project_path: file.workspace.project_path.clone(),
        exported_at: file.exported_at.clone(),
        app_version: file.app_version.clone(),
        counts,
    }
}

#[cfg(test)]
#[path = "../__tests__/domain_workspace_transfer.rs"]
mod tests;
