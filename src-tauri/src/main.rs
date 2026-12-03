// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if piettro_cli::is_cli_invocation(&args) {
        return piettro_cli::run(&args);
    }
    piettro_lib::run();
    ExitCode::SUCCESS
}
