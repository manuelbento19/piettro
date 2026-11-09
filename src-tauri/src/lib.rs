mod agents;
mod app;
mod commands;
mod domain;
mod errors;
mod persistence;
mod repositories;
mod utils;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("piettro.db");
            let db = persistence::Db::open(&db_path)?;
            app.manage(app::AppState::new(db));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::workspace::workspace_list,
            commands::workspace::workspace_create,
            commands::workspace::workspace_rename,
            commands::workspace::workspace_update,
            commands::workspace::workspace_open,
            commands::workspace::workspace_set_viewport,
            commands::workspace::workspace_delete,
            commands::canvas::canvas_load,
            commands::canvas::canvas_save,
            commands::agent::agent_list_providers,
            commands::agent::agent_preset_list,
            commands::agent::agent_preset_create,
            commands::agent::agent_preset_update,
            commands::agent::agent_preset_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
