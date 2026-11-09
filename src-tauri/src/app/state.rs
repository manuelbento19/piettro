use crate::persistence::Db;
use crate::repositories::agent_preset::AgentPresetRepo;
use crate::repositories::canvas::CanvasRepo;
use crate::repositories::workspace::WorkspaceRepo;
use crate::terminal::TerminalManager;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub workspaces: WorkspaceRepo,
    pub canvas: CanvasRepo,
    pub presets: AgentPresetRepo,
    pub terminals: TerminalManager,
}

impl AppState {
    pub fn new(db: Db) -> Self {
        Self {
            workspaces: WorkspaceRepo::new(db.clone()),
            canvas: CanvasRepo::new(db.clone()),
            presets: AgentPresetRepo::new(db.clone()),
            terminals: TerminalManager::new(),
            db,
        }
    }
}
