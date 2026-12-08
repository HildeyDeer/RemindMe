use std::sync::Arc;

use tauri::{Manager, State};

use crate::core::AppCore;
use crate::settings::SettingsDto;
use crate::state::{AppStateDto, ReminderKind};

#[tauri::command]
pub fn get_state(core: State<'_, Arc<AppCore>>) -> AppStateDto {
    core.snapshot()
}

#[tauri::command]
pub fn get_settings(core: State<'_, Arc<AppCore>>) -> SettingsDto {
    core.settings()
}

#[tauri::command]
pub fn minimize_main_window(app: tauri::AppHandle) {
    #[cfg(desktop)]
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.minimize();
    }
    #[cfg(mobile)]
    let _ = app;
}

#[tauri::command]
pub fn hide_main_window(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
pub fn open_external_url(
    app: tauri::AppHandle,
    url: String,
    core: State<'_, Arc<AppCore>>,
) -> Result<(), String> {
    crate::external::open_url(&app, &url, core.settings().language)
}

#[tauri::command]
pub fn take_android_action(app: tauri::AppHandle) -> Option<serde_json::Value> {
    #[cfg(target_os = "android")]
    {
        crate::android::take_pending_action(&app)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        None
    }
}

#[tauri::command]
pub fn update_settings(
    settings: SettingsDto,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).update_settings(settings)
}

#[tauri::command]
pub fn pause_all(core: State<'_, Arc<AppCore>>) -> Result<AppStateDto, String> {
    core_arc(&core).pause_all()
}

#[tauri::command]
pub fn resume_all(core: State<'_, Arc<AppCore>>) -> Result<AppStateDto, String> {
    core_arc(&core).resume_all()
}

#[tauri::command]
pub fn set_reminder_paused(
    kind: ReminderKind,
    paused: bool,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).set_reminder_paused(kind, paused)
}

#[tauri::command]
pub fn complete_activity(
    kind: ReminderKind,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).complete_activity(kind)
}

#[tauri::command]
pub fn snooze(
    kind: ReminderKind,
    minutes: Option<u32>,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).snooze(kind, minutes)
}

#[tauri::command]
pub fn reset_timer(
    kind: ReminderKind,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).reset_timer(kind)
}

#[tauri::command]
pub fn toggle_reminder(
    kind: ReminderKind,
    enabled: bool,
    core: State<'_, Arc<AppCore>>,
) -> Result<AppStateDto, String> {
    core_arc(&core).toggle_reminder(kind, enabled)
}

fn core_arc(core: &State<'_, Arc<AppCore>>) -> Arc<AppCore> {
    Arc::clone(core.inner())
}
