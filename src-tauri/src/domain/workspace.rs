use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WorkspaceIcon {
    #[default]
    Folder,
    Code,
    Globe,
    Rocket,
    FlaskConical,
    BookOpen,
    Terminal,
    Layers,
}

impl WorkspaceIcon {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Folder => "folder",
            Self::Code => "code",
            Self::Globe => "globe",
            Self::Rocket => "rocket",
            Self::FlaskConical => "flask-conical",
            Self::BookOpen => "book-open",
            Self::Terminal => "terminal",
            Self::Layers => "layers",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "folder" => Some(Self::Folder),
            "code" => Some(Self::Code),
            "globe" => Some(Self::Globe),
            "rocket" => Some(Self::Rocket),
            "flask-conical" => Some(Self::FlaskConical),
            "book-open" => Some(Self::BookOpen),
            "terminal" => Some(Self::Terminal),
            "layers" => Some(Self::Layers),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum WorkspaceColor {
    #[default]
    Cobalt,
    Violet,
    Emerald,
    Teal,
    Amber,
    Rose,
    Sky,
    Slate,
}

impl WorkspaceColor {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Cobalt => "cobalt",
            Self::Violet => "violet",
            Self::Emerald => "emerald",
            Self::Teal => "teal",
            Self::Amber => "amber",
            Self::Rose => "rose",
            Self::Sky => "sky",
            Self::Slate => "slate",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "cobalt" => Some(Self::Cobalt),
            "violet" => Some(Self::Violet),
            "emerald" => Some(Self::Emerald),
            "teal" => Some(Self::Teal),
            "amber" => Some(Self::Amber),
            "rose" => Some(Self::Rose),
            "sky" => Some(Self::Sky),
            "slate" => Some(Self::Slate),
            _ => None,
        }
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
