use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WorkspaceIcon {
    Folder,
    Code,
    Globe,
    Rocket,
    FlaskConical,
    BookOpen,
    Terminal,
    Layers,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WorkspaceColor {
    Cobalt,
    Violet,
    Emerald,
    Teal,
    Amber,
    Rose,
    Sky,
    Slate,
}

impl Default for WorkspaceIcon {
    fn default() -> Self {
        WorkspaceIcon::Folder
    }
}

impl Default for WorkspaceColor {
    fn default() -> Self {
        WorkspaceColor::Cobalt
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub project_path: String,
    pub viewport_x: f64,
    pub viewport_y: f64,
    pub viewport_zoom: f64,
    pub created_at: String,
    pub updated_at: String,
    pub last_opened_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<WorkspaceIcon>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<WorkspaceColor>,
}
