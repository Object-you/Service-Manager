// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod service;

use std::sync::Arc;

use service::{
    load_runtime_snapshot, load_services, remove_service, restart_service, send_service_input,
    start_service, stop_all_services, stop_service, upsert_service, AppShared,
};

fn main() {
    let app_state = Arc::new(AppShared::new());
    let app_state_for_exit = app_state.clone();

    let app = tauri::Builder::default()
        .manage(app_state.clone())
        .invoke_handler(tauri::generate_handler![
            load_services,
            load_runtime_snapshot,
            upsert_service,
            remove_service,
            start_service,
            stop_service,
            restart_service,
            send_service_input
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(move |_, event| {
        if matches!(event, tauri::RunEvent::ExitRequested { .. }) {
            let _ = stop_all_services(&app_state_for_exit);
        }
    });
}
