use std::collections::{BTreeSet, HashMap};

use rusqlite::{Connection, OptionalExtension, params_from_iter};

use crate::domain::agent_preset::AgentLaunchConfig;
use crate::domain::workspace::{WorkspaceColor, WorkspaceIcon};
use crate::domain::workspace_transfer::{
    self, WorkspaceFile, WorkspaceFileCanvas, WorkspaceFilePreset, WorkspaceFilePrompt,
    WorkspaceFileViewport, WorkspaceFileWorkspace,
};
use crate::errors::{AppError, AppResult};
use crate::repositories::{edge, node};
use crate::utils::now_iso;

pub(super) fn build_export_file(conn: &Connection, workspace_id: &str) -> AppResult<WorkspaceFile> {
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

    let mut presets_by_id = load_export_presets(conn, &preset_ids)?;
    let mut presets = Vec::with_capacity(preset_ids.len());
    for id in &preset_ids {
        if let Some(preset) = presets_by_id.remove(id) {
            presets.push(preset);
        }
    }

    let mut prompts_by_id = load_export_prompts(conn, &prompt_ids)?;
    let mut prompts = Vec::with_capacity(prompt_ids.len());
    for id in &prompt_ids {
        if let Some(entry) = prompts_by_id.remove(id) {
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
            icon: icon.and_then(|value| WorkspaceIcon::parse(&value)),
            color: color.and_then(|value| WorkspaceColor::parse(&value)),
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

fn load_export_presets(
    conn: &Connection,
    ids: &BTreeSet<String>,
) -> AppResult<HashMap<String, WorkspaceFilePreset>> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let placeholders = vec!["?"; ids.len()].join(",");
    let sql = format!(
        "SELECT id, name, provider, config FROM agent_presets WHERE id IN ({placeholders})"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(ids.iter().map(String::as_str)), |row| {
        let config_json: String = row.get(3)?;
        Ok(WorkspaceFilePreset {
            id: row.get(0)?,
            name: row.get(1)?,
            provider: row.get(2)?,
            config: AgentLaunchConfig::from_stored_json(&config_json),
        })
    })?;
    let mut out = HashMap::with_capacity(ids.len());
    for row in rows {
        let preset = row?;
        out.insert(preset.id.clone(), preset);
    }
    Ok(out)
}

fn load_export_prompts(
    conn: &Connection,
    ids: &BTreeSet<String>,
) -> AppResult<HashMap<String, WorkspaceFilePrompt>> {
    if ids.is_empty() {
        return Ok(HashMap::new());
    }
    let placeholders = vec!["?"; ids.len()].join(",");
    let sql = format!("SELECT id, name, content FROM prompts WHERE id IN ({placeholders})");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(ids.iter().map(String::as_str)), |row| {
        Ok(WorkspaceFilePrompt {
            id: row.get(0)?,
            name: row.get(1)?,
            content: row.get(2)?,
        })
    })?;
    let mut out = HashMap::with_capacity(ids.len());
    for row in rows {
        let prompt = row?;
        out.insert(prompt.id.clone(), prompt);
    }
    Ok(out)
}
