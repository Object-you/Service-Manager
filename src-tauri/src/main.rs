// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod remote_server;
mod service;

#[cfg(target_os = "macos")]
use cocoa::{
    appkit::NSWindow,
    base::{id, NO},
};
use std::sync::Arc;
#[cfg(target_os = "macos")]
use tauri::{Manager, PhysicalPosition, SystemTray, SystemTrayEvent, WindowEvent};

use remote_server::{
    connect_remote_server, disconnect_remote_server, list_remote_servers,
    load_remote_server_metrics, RemoteServerState,
};
use service::{
    load_runtime_snapshot, load_services, remove_service, restart_service, send_service_input,
    start_service, stop_all_services, stop_service, upsert_service, AppShared,
};

fn main() {
    let app_state = Arc::new(AppShared::new());
    let app_state_for_exit = app_state.clone();
    let remote_server_state = Arc::new(RemoteServerState::new());

    let builder = tauri::Builder::default()
        .manage(app_state.clone())
        .manage(remote_server_state)
        .invoke_handler(tauri::generate_handler![
            load_services,
            load_runtime_snapshot,
            upsert_service,
            remove_service,
            start_service,
            stop_service,
            restart_service,
            send_service_input,
            connect_remote_server,
            list_remote_servers,
            load_remote_server_metrics,
            disconnect_remote_server
        ]);

    #[cfg(target_os = "macos")]
    let builder = builder
        .system_tray(SystemTray::new())
        .on_system_tray_event(|app, event| {
            if let SystemTrayEvent::LeftClick { position, size, .. } = event {
                if let Some(window) = app.get_window("tray") {
                    if window.is_visible().unwrap_or(false) {
                        let _ = window.hide();
                    } else {
                        if let Ok(window_size) = window.outer_size() {
                            let x = (position.x + size.width / 2.0
                                - window_size.width as f64 / 2.0)
                                .max(8.0);
                            let y = position.y + size.height;
                            let _ = window.set_position(PhysicalPosition::new(x, y));
                        }
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
            }
        });

    let app = builder
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    #[cfg(target_os = "macos")]
    if let Some(window) = app.get_window("tray") {
        // 透明浮窗使用 CSS 圆角阴影，关闭 NSWindow 自带的直角阴影，避免出现灰色外框。
        if let Ok(ns_window) = window.ns_window() {
            unsafe { (ns_window as id).setHasShadow_(NO) };
        }
        let tray_window = window.clone();
        window.on_window_event(move |event| {
            if matches!(event, WindowEvent::Focused(false)) {
                let _ = tray_window.hide();
            }
        });
    }

    app.run(move |_, event| {
        if matches!(event, tauri::RunEvent::ExitRequested { .. }) {
            let _ = stop_all_services(&app_state_for_exit);
        }
    });
}
