use std::collections::{HashMap, HashSet};

use rusqlite::{Connection, params};

use crate::domain::agent_preset::{self, AgentLaunchConfig};
use crate::domain::canvas;
use crate::domain::edge::CanvasEdge;
use crate::domain::prompt;
use crate::domain::workspace::{Workspace, WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::{self, WorkspaceFile};
use crate::errors::{AppError, AppResult};
use crate::repositories::{edge, node};
use crate::utils::{generate_uuid, now_iso};

pub(super) fn import_workspace(
    conn: &Connection,
    file: &WorkspaceFile,
    workspace_id: &str,
    final_name: &str,
    project_path: &str,
    icon: Option<WorkspaceIcon>,
    color: Option<WorkspaceColor>,
) -> AppResult<Workspace> {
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
            .find(|row| row.provider == provider && row.name == name && row.config == config)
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

    let mut node_id_map: HashMap<String, String> = HashMap::with_capacity(file.canvas.nodes.len());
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
        let source = node_id_map
            .get(&original.source_id)
            .cloned()
            .ok_or_else(|| {
                AppError::InvalidInput(format!(
                    "edge '{}' references unknown source node '{}'",
                    original.id, original.source_id
                ))
            })?;
        let target = node_id_map
            .get(&original.target_id)
            .cloned()
            .ok_or_else(|| {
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
            icon.map(WorkspaceIcon::as_str),
            color.map(WorkspaceColor::as_str),
        ],
    )?;
    node::insert(&tx, workspace_id, &new_nodes, &now)?;
    edge::insert(&tx, workspace_id, &new_edges, &now)?;
    tx.commit()?;

    Ok(Workspace {
        id: workspace_id.to_string(),
        name: final_name.to_string(),
        project_path: project_path.to_string(),
        viewport_x: viewport.x,
        viewport_y: viewport.y,
        viewport_zoom: viewport.zoom,
        created_at: now.clone(),
        updated_at: now.clone(),
        last_opened_at: Some(now),
        icon,
        color,
    })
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
            config: AgentLaunchConfig::from_stored_json(&config_json),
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
