use crate::persistence::Db;
use crate::repositories::workspace::WorkspaceRepo;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub workspaces: WorkspaceRepo,
}

impl AppState {
    pub fn new(db: Db) -> Self {
        Self {
            workspaces: WorkspaceRepo::new(db.clone()),
            db,
        }
    }
}
