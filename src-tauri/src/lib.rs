#[cfg(target_os = "android")]
mod android;
mod commands;
mod core;
mod external;
mod history;
mod license;
mod notifications;
mod settings;
mod sound;
mod state;
mod timer;
#[cfg(desktop)]
mod tray;
mod updater;

use std::sync::Arc;

#[cfg(desktop)]
use tauri::WindowEvent;
use tauri::{Manager, RunEvent};

use crate::core::AppCore;
use crate::settings::SettingsDto;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(android::plugin());
    builder
        .setup(|app| {
            let handle = app.handle().clone();

            let loaded_settings = match settings::load(&handle) {
                Ok(settings) => settings,
                Err(error) => {
                    eprintln!("Не удалось загрузить настройки, используются значения по умолчанию: {error}");
                    SettingsDto::default()
                }
            };

            #[cfg(desktop)]
            let start_minimized = loaded_settings.start_minimized;
            #[cfg(desktop)]
            let always_on_top = loaded_settings.always_on_top;
            let window_title = loaded_settings.language.window_title();
            let water_plan = settings::load_water_plan(&handle);
            let core = Arc::new(AppCore::new(
                handle.clone(),
                loaded_settings,
                water_plan,
            ));

            app.manage(Arc::clone(&core));
            #[cfg(desktop)]
            tray::setup(&handle)?;

            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_title(window_title);
                #[cfg(desktop)]
                {
                    let _ = window.set_always_on_top(always_on_top);
                    if start_minimized {
                        let _ = window.hide();
                    }
                }
            }

            core.start();
            #[cfg(target_os = "android")]
            android::sync(&handle, &core.snapshot(), false, true);
            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(desktop)]
            {
                if window.label() != "main" {
                    return;
                }

                if let WindowEvent::CloseRequested { api, .. } = event {
                    // Крестик скрывает окно в трей. Полный выход — только через
                    // меню трея «Выход».
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            #[cfg(mobile)]
            {
                let _ = (window, event);
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::get_settings,
            commands::minimize_main_window,
            commands::hide_main_window,
            commands::open_external_url,
            commands::take_android_action,
            commands::get_license_status,
            commands::activate_license,
            commands::deactivate_license,
            commands::get_stats,
            commands::export_stats_json,
            commands::export_stats_file,
            commands::import_stats_json,
            commands::import_stats_file,
            commands::install_update,
            commands::get_android_permissions,
            commands::open_android_settings,
            commands::update_settings,
            commands::pause_all,
            commands::resume_all,
            commands::set_reminder_paused,
            commands::complete_activity,
            commands::snooze,
            commands::reset_timer,
            commands::toggle_reminder,
        ])
        .build(tauri::generate_context!())
        .expect("Не удалось собрать приложение RemindMe")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if let Some(core) = app.try_state::<Arc<AppCore>>() {
                    core.shutdown();
                }
            }
        });
}
