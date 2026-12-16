use std::collections::{BTreeSet, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::domain::agent_preset::{self, AgentLaunchConfig};
use crate::domain::canvas;
use crate::domain::edge::CanvasEdge;
use crate::domain::prompt;
use crate::domain::validation::validate_id;
use crate::domain::workspace::{Workspace, WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::{
    self, MAX_FILE_BYTES, WorkspaceFile, WorkspaceFileCanvas, WorkspaceFilePreset,
    WorkspaceFilePrompt, WorkspaceFileSummary, WorkspaceFileViewport, WorkspaceFileWorkspace,
};
use crate::errors::{AppError, AppResult};
use crate::persistence::Db;
use crate::repositories::{edge, node};
use crate::utils::now_iso;
use crate::utils::uuid::generate_uuid;

#[derive(Clone)]
pub struct TransferRepo {
    db: Arc<Db>,
}

impl TransferRepo {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db) }
    }

    /// Export a workspace as a pretty-printed JSON `.piettro` file. Presets and
    /// prompts are included only when a canvas node references them. Returns the
    /// final path, with a `.piettro` extension ensured.
    pub fn export(&self, workspace_id: &str, path: &Path) -> AppResult<String> {
        validate_id(workspace_id, "workspace id")?;
        let file = self
            .db
            .with_conn(|conn| build_export_file(conn, workspace_id))?;
        let bytes = serde_json::to_vec_pretty(&file)?;
        if bytes.len() > MAX_FILE_BYTES {
            return Err(AppError::InvalidInput(format!(
                "workspace is too large to export (max {} MB)",
                MAX_FILE_BYTES / (1024 * 1024)
            )));
        }

        let final_path = ensure_piettro_extension(path);
        write_atomic(&final_path, &bytes)?;
        Ok(final_path.to_string_lossy().into_owned())
    }

    /// Read and validate a `.piettro` file without touching the database.
    pub fn inspect(path: &Path) -> AppResult<WorkspaceFileSummary> {
        let file = read_workspace_file(path)?;
        Ok(workspace_transfer::summary(&file))
    }

    /// Import a `.piettro` file as a brand new workspace.
    ///
    /// Every workspace, node and edge id is regenerated and all references are
    /// remapped, because those ids are global primary keys. Referenced presets
    /// and prompts are reused when an identical entry already exists, otherwise
    /// they are created. The whole import runs in one transaction.
    pub fn import(
        &self,
        path: &Path,
        project_path: String,
        name: Option<String>,
        icon: Option<WorkspaceIcon>,
        color: Option<WorkspaceColor>,
    ) -> AppResult<Workspace> {
        let file = read_workspace_file(path)?;

        let project_path = project_path.trim().to_string();
        if project_path.is_empty() {
            return Err(AppError::InvalidInput("project folder is required".into()));
        }
        if !Path::new(&project_path).is_dir() {
            return Err(AppError::InvalidInput(format!(
                "project directory does not exist: {project_path}"
            )));
        }

        let final_name = match name {
            Some(name) if !name.trim().is_empty() => {
                workspace_transfer::validate_workspace_name(&name)?
            }
            _ => workspace_transfer::validate_workspace_name(&file.workspace.name)?,
        };
        let icon = icon.or(file.workspace.icon);
        let color = color.or(file.workspace.color);
        let workspace_id = generate_uuid();

        self.db.with_conn(|conn| {
            let now = now_iso()?;
            let tx = conn.unchecked_transaction()?;

            let referenced_presets: HashSet<&str> = file
                .canvas
                .nodes
                .iter()
                .filter_map(workspace_transfer::referenced_preset_ids)
                .collect();
            let referenced_prompts: HashSet<&str> = file
                .canvas
                .nodes
                .iter()
                .flat_map(workspace_transfer::referenced_prompt_ids)
                .collect();

            let mut existing_presets = load_existing_presets(&tx)?;
            let mut preset_map: HashMap<String, String> = HashMap::new();
            for preset in &file.presets {
                if !referenced_presets.contains(preset.id.as_str()) {
                    continue;
                }
                let name = agent_preset::validate_name(&preset.name)?;
                let provider = agent_preset::validate_provider(&preset.provider)?;
                let config = agent_preset::validate_config(&preset.config)?;

                let existing = existing_presets
                    .iter()
                    .find(|row| {
                        row.provider == provider
                            && row.name == name
                            && configs_equal(&row.config, &config)
                    })
                    .map(|row| row.id.clone());

                let id = match existing {
                    Some(id) => id,
                    None => {
                        let new_id = generate_uuid();
                        let config_json = serde_json::to_string(&config)?;
                        tx.execute(
                            "INSERT INTO agent_presets (id, name, provider, config, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
                            params![new_id, name, provider, config_json, now],
                        )?;
                        existing_presets.push(ExistingPreset {
                            id: new_id.clone(),
                            name,
                            provider,
                            config,
                        });
                        new_id
                    }
                };
                preset_map.insert(preset.id.clone(), id);
            }

            let mut existing_prompts = load_existing_prompts(&tx)?;
            let mut prompt_map: HashMap<String, String> = HashMap::new();
            for entry in &file.prompts {
                if !referenced_prompts.contains(entry.id.as_str()) {
                    continue;
                }
                let name = prompt::validate_name(&entry.name)?;
                let content = prompt::validate_content(&entry.content)?;

                let existing = existing_prompts
                    .iter()
                    .find(|row| row.name == name && row.content == content)
                    .map(|row| row.id.clone());

                let id = match existing {
                    Some(id) => id,
                    None => {
                        let new_id = generate_uuid();
                        tx.execute(
                            "INSERT INTO prompts (id, name, content, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)",
                            params![new_id, name, content, now],
                        )?;
                        existing_prompts.push(ExistingPrompt {
                            id: new_id.clone(),
                            name,
                            content,
                        });
                        new_id
                    }
                };
                prompt_map.insert(entry.id.clone(), id);
            }

            let mut node_id_map: HashMap<String, String> =
                HashMap::with_capacity(file.canvas.nodes.len());
            let mut new_nodes = Vec::with_capacity(file.canvas.nodes.len());
            for node in &file.canvas.nodes {
                let mut next = node.clone();
                let new_id = generate_uuid();
                node_id_map.insert(node.id.clone(), new_id.clone());
                next.id = new_id;
                workspace_transfer::remap_node_data(&mut next.data, &preset_map, &prompt_map);
                new_nodes.push(next);
            }

            let mut new_edges = Vec::with_capacity(file.canvas.edges.len());
            for original in &file.canvas.edges {
                let source = node_id_map.get(&original.source_id).cloned().ok_or_else(|| {
                    AppError::InvalidInput(format!(
                        "edge '{}' references unknown source node '{}'",
                        original.id, original.source_id
                    ))
                })?;
                let target = node_id_map.get(&original.target_id).cloned().ok_or_else(|| {
                    AppError::InvalidInput(format!(
                        "edge '{}' references unknown target node '{}'",
                        original.id, original.target_id
                    ))
                })?;
                new_edges.push(CanvasEdge {
                    id: generate_uuid(),
                    source_id: source,
                    target_id: target,
                    source_handle: original.source_handle.clone(),
                    target_handle: original.target_handle.clone(),
                });
            }
            canvas::validate(&new_nodes, &new_edges)?;

            let viewport = &file.workspace.viewport;
            tx.execute(
                "INSERT INTO workspaces (id, name, project_path, viewport_x, viewport_y, viewport_zoom, created_at, updated_at, last_opened_at, icon, color) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7, ?8, ?9)",
                params![
                    workspace_id,
                    final_name,
                    project_path,
                    viewport.x,
                    viewport.y,
                    viewport.zoom,
                    now,
                    enum_storage(icon),
                    enum_storage(color),
                ],
            )?;
            node::insert(&tx, &workspace_id, &new_nodes, &now)?;
            edge::insert(&tx, &workspace_id, &new_edges, &now)?;
            tx.commit()?;

            Ok(Workspace {
                id: workspace_id,
                name: final_name,
                project_path,
                viewport_x: viewport.x,
                viewport_y: viewport.y,
                viewport_zoom: viewport.zoom,
                created_at: now.clone(),
                updated_at: now.clone(),
                last_opened_at: Some(now),
                icon,
                color,
            })
        })
    }
}

struct ExistingPreset {
    id: String,
    name: String,
    provider: String,
    config: AgentLaunchConfig,
}

struct ExistingPrompt {
    id: String,
    name: String,
    content: String,
}

fn configs_equal(a: &AgentLaunchConfig, b: &AgentLaunchConfig) -> bool {
    a.model == b.model && a.agent == b.agent
}

fn load_existing_presets(conn: &Connection) -> AppResult<Vec<ExistingPreset>> {
    let mut stmt = conn.prepare("SELECT id, name, provider, config FROM agent_presets")?;
    let rows = stmt.query_map([], |row| {
        let id: String = row.get(0)?;
        let name: String = row.get(1)?;
        let provider: String = row.get(2)?;
        let config_json: String = row.get(3)?;
        Ok(ExistingPreset {
            id,
            name,
            provider,
            config: serde_json::from_str(&config_json).unwrap_or_default(),
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

fn load_existing_prompts(conn: &Connection) -> AppResult<Vec<ExistingPrompt>> {
    let mut stmt = conn.prepare("SELECT id, name, content FROM prompts")?;
    let rows = stmt.query_map([], |row| {
        Ok(ExistingPrompt {
            id: row.get(0)?,
            name: row.get(1)?,
            content: row.get(2)?,
        })
    })?;
    let mut out = Vec::new();
    for row in rows {
        out.push(row?);
    }
    Ok(out)
}

fn build_export_file(conn: &Connection, workspace_id: &str) -> AppResult<WorkspaceFile> {
    let row = conn
        .query_row(
            "SELECT name, project_path, viewport_x, viewport_y, viewport_zoom, icon, color FROM workspaces WHERE id = ?1",
            [workspace_id],
            |row| {
                let icon: Option<String> = row.get(5)?;
                let color: Option<String> = row.get(6)?;
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, f64>(2)?,
                    row.get::<_, f64>(3)?,
                    row.get::<_, f64>(4)?,
                    icon,
                    color,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound("workspace not found".into()))?;

    let (name, project_path, viewport_x, viewport_y, viewport_zoom, icon, color) = row;
    let nodes = node::list(conn, workspace_id)?;
    let edges = edge::list(conn, workspace_id)?;

    let mut preset_ids: BTreeSet<String> = BTreeSet::new();
    let mut prompt_ids: BTreeSet<String> = BTreeSet::new();
    for canvas_node in &nodes {
        if let Some(id) = workspace_transfer::referenced_preset_ids(canvas_node) {
            preset_ids.insert(id.to_string());
        }
        for id in workspace_transfer::referenced_prompt_ids(canvas_node) {
            prompt_ids.insert(id.to_string());
        }
    }

    let mut presets = Vec::new();
    for id in &preset_ids {
        let preset = conn
            .query_row(
                "SELECT id, name, provider, config FROM agent_presets WHERE id = ?1",
                [id],
                |row| {
                    let config_json: String = row.get(3)?;
                    Ok(WorkspaceFilePreset {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        provider: row.get(2)?,
                        config: serde_json::from_str(&config_json).unwrap_or_default(),
                    })
                },
            )
            .optional()?;
        if let Some(preset) = preset {
            presets.push(preset);
        }
    }

    let mut prompts = Vec::new();
    for id in &prompt_ids {
        let entry = conn
            .query_row(
                "SELECT id, name, content FROM prompts WHERE id = ?1",
                [id],
                |row| {
                    Ok(WorkspaceFilePrompt {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        content: row.get(2)?,
                    })
                },
            )
            .optional()?;
        if let Some(entry) = entry {
            prompts.push(entry);
        }
    }

    Ok(WorkspaceFile {
        format: workspace_transfer::FORMAT.to_string(),
        version: workspace_transfer::VERSION,
        exported_at: now_iso()?,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        workspace: WorkspaceFileWorkspace {
            name,
            icon: parse_enum(icon),
            color: parse_enum(color),
            project_path,
            viewport: WorkspaceFileViewport {
                x: viewport_x,
                y: viewport_y,
                zoom: viewport_zoom,
            },
        },
        canvas: WorkspaceFileCanvas { nodes, edges },
        presets,
        prompts,
    })
}

fn read_workspace_file(path: &Path) -> AppResult<WorkspaceFile> {
    let metadata = std::fs::metadata(path)?;
    if !metadata.is_file() {
        return Err(AppError::InvalidInput(
            "workspace file is not a regular file".into(),
        ));
    }
    if metadata.len() as usize > MAX_FILE_BYTES {
        return Err(AppError::InvalidInput(format!(
            "workspace file is too large (max {} MB)",
            MAX_FILE_BYTES / (1024 * 1024)
        )));
    }

    let bytes = std::fs::read(path)?;
    if bytes.len() > MAX_FILE_BYTES {
        return Err(AppError::InvalidInput(format!(
            "workspace file is too large (max {} MB)",
            MAX_FILE_BYTES / (1024 * 1024)
        )));
    }

    let file: WorkspaceFile = serde_json::from_slice(&bytes)
        .map_err(|error| AppError::InvalidInput(format!("invalid workspace file: {error}")))?;
    workspace_transfer::validate(&file)?;
    Ok(file)
}

fn parse_enum<T: DeserializeOwned>(value: Option<String>) -> Option<T> {
    value.and_then(|raw| serde_json::from_value(Value::String(raw)).ok())
}

fn enum_storage<T: Serialize>(value: Option<T>) -> Option<String> {
    value.map(|inner| {
        serde_json::to_string(&inner)
            .unwrap_or_default()
            .trim_matches('"')
            .to_string()
    })
}

fn ensure_piettro_extension(path: &Path) -> PathBuf {
    let has_extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("piettro"))
        .unwrap_or(false);
    if has_extension {
        path.to_path_buf()
    } else {
        let mut os = path.as_os_str().to_os_string();
        os.push(".piettro");
        PathBuf::from(os)
    }
}

fn write_atomic(path: &Path, bytes: &[u8]) -> AppResult<()> {
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(".tmp");
    let tmp_path = PathBuf::from(tmp_os);

    if let Err(error) = std::fs::write(&tmp_path, bytes) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(error.into());
    }
    #[cfg(windows)]
    {
        if path.exists() {
            let _ = std::fs::remove_file(path);
        }
    }
    if let Err(error) = std::fs::rename(&tmp_path, path) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(error.into());
    }
    Ok(())
}

#[cfg(test)]
#[path = "../__tests__/repositories_transfer.rs"]
mod tests;
