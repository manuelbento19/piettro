mod agents;
mod app;
mod browser;
mod commands;
mod control;
mod domain;
mod errors;
mod git;
mod logging;
mod persistence;
mod repositories;
mod terminal;
mod utils;

#[cfg(test)]
#[path = "__tests__/support.rs"]
mod test_support;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            if let Err(error) = logging::init(&data_dir) {
                eprintln!("piettro: could not initialize logging: {error}");
            }
            let db_path = data_dir.join("piettro.db");
            let db = persistence::Db::open(&db_path)?;
            let state = app::AppState::new(db);
            let control = control::AppControl::start(
                &data_dir,
                Some(app.handle().clone()),
                state.terminals.clone(),
                state.workspaces.clone(),
            );
            app.manage(state);
            app.manage(control);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::workspace::workspace_list,
            commands::workspace::workspace_create,
            commands::workspace::workspace_update,
            commands::workspace::workspace_open,
            commands::workspace::workspace_set_viewport,
            commands::workspace::workspace_delete,
            commands::transfer::workspace_inspect,
            commands::transfer::workspace_export,
            commands::transfer::workspace_import,
            commands::canvas::canvas_load,
            commands::canvas::canvas_save,
            commands::browser::browser_preview_url,
            commands::agent::agent_list_providers,
            commands::agent::agent_preset_list,
            commands::agent::agent_preset_create,
            commands::agent::agent_preset_update,
            commands::agent::agent_preset_delete,
            commands::prompt::prompt_list,
            commands::prompt::prompt_create,
            commands::prompt::prompt_update,
            commands::prompt::prompt_delete,
            commands::settings::settings_get,
            commands::settings::settings_set,
            commands::terminal::terminal_start,
            commands::terminal::terminal_write,
            commands::terminal::terminal_resize,
            commands::terminal::terminal_kill,
            commands::terminal::terminal_kill_by_node,
            commands::terminal::terminal_list,
            commands::terminal::terminal_sync_role,
            commands::terminal::terminal_attach_by_node,
            commands::control::control_respond,
            commands::git::git_status,
            commands::git::git_init,
            commands::git::git_diff,
            commands::git::git_stage,
            commands::git::git_unstage,
            commands::git::git_commit,
            commands::git::git_branches,
            commands::git::git_branch_switch,
            commands::git::git_branch_create,
            commands::git::git_fetch,
            commands::git::git_pull,
            commands::git::git_push,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Piettro")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                let state = app_handle.state::<app::AppState>();
                state.terminals.shutdown_all();
                browser::shutdown();
                app_handle.state::<control::AppControl>().shutdown();
            }
        });
}
