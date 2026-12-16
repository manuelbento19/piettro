use crate::persistence::Db;
use crate::repositories::agent_preset::AgentPresetRepo;
use crate::repositories::canvas::CanvasRepo;
use crate::repositories::prompt::PromptRepo;
use crate::repositories::settings::SettingsRepo;
use crate::repositories::transfer::TransferRepo;
use crate::repositories::workspace::WorkspaceRepo;
use crate::terminal::TerminalManager;

#[derive(Clone)]
pub struct AppState {
    pub workspaces: WorkspaceRepo,
    pub canvas: CanvasRepo,
    pub presets: AgentPresetRepo,
    pub prompts: PromptRepo,
    pub settings: SettingsRepo,
    pub transfer: TransferRepo,
    pub terminals: TerminalManager,
}

impl AppState {
    pub fn new(db: Db) -> Self {
        let transfer = TransferRepo::new(db.clone());
        Self {
            workspaces: WorkspaceRepo::new(db.clone()),
            canvas: CanvasRepo::new(db.clone()),
            presets: AgentPresetRepo::new(db.clone()),
            prompts: PromptRepo::new(db.clone()),
            settings: SettingsRepo::new(db),
            transfer,
            terminals: TerminalManager::new(),
        }
    }
}
