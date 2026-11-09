use crate::persistence::Db;
use crate::repositories::canvas::CanvasRepo;
use crate::repositories::workspace::WorkspaceRepo;

#[derive(Clone)]
pub struct AppState {
    pub db: Db,
    pub workspaces: WorkspaceRepo,
    pub canvas: CanvasRepo,
}

impl AppState {
    pub fn new(db: Db) -> Self {
        Self {
            workspaces: WorkspaceRepo::new(db.clone()),
            canvas: CanvasRepo::new(db.clone()),
            db,
        }
    }
}
