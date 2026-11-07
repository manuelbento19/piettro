mod app;
mod commands;
mod domain;
mod errors;
mod persistence;
mod repositories;
mod utils;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app_dir = std::env::var_os("HOME")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| std::env::temp_dir())
        .join(".piettro");
    std::fs::create_dir_all(&app_dir).expect("create app dir");
    let db_path = app_dir.join("piettro.db");
    let db = persistence::Db::open(&db_path).expect("init db");
    let state = app::AppState::new(db);

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            commands::workspace::workspace_list,
            commands::workspace::workspace_create,
            commands::workspace::workspace_rename,
            commands::workspace::workspace_update,
            commands::workspace::workspace_open,
            commands::workspace::workspace_set_viewport,
            commands::workspace::workspace_delete,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
