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
pub fn get_license_status(app: tauri::AppHandle) -> crate::license::LicenseStatusDto {
    crate::license::status(&app)
}

#[tauri::command]
pub fn activate_license(
    app: tauri::AppHandle,
    key: String,
) -> Result<crate::license::LicenseStatusDto, String> {
    crate::license::activate(&app, &key)
}

#[tauri::command]
pub fn deactivate_license(
    app: tauri::AppHandle,
) -> Result<crate::license::LicenseStatusDto, String> {
    crate::license::deactivate(&app)
}

#[tauri::command]
pub fn get_stats(
    app: tauri::AppHandle,
    days: Option<u32>,
    core: State<'_, Arc<AppCore>>,
) -> crate::history::StatsDto {
    let days = days.unwrap_or(7).clamp(1, 90);
    if !crate::license::status(&app).active {
        return crate::history::StatsDto::locked(days);
    }
    core.stats(days)
}

#[tauri::command]
pub fn export_stats_json(
    app: tauri::AppHandle,
    core: State<'_, Arc<AppCore>>,
) -> Result<String, String> {
    if !crate::license::status(&app).active {
        return Err("Pro is required".to_string());
    }
    core.export_history()
}

#[tauri::command]
pub fn export_stats_file(
    app: tauri::AppHandle,
    core: State<'_, Arc<AppCore>>,
    path: String,
) -> Result<(), String> {
    if !crate::license::status(&app).active {
        return Err("Pro is required".to_string());
    }
    let json = core.export_history()?;
    std::fs::write(&path, json).map_err(|error| format!("Could not write the file: {error}"))
}

#[tauri::command]
pub fn import_stats_json(
    app: tauri::AppHandle,
    core: State<'_, Arc<AppCore>>,
    json: String,
) -> Result<(), String> {
    if !crate::license::status(&app).active {
        return Err("Pro is required".to_string());
    }
    core.import_history(&json)
}

#[tauri::command]
pub fn import_stats_file(
    app: tauri::AppHandle,
    core: State<'_, Arc<AppCore>>,
    path: String,
) -> Result<(), String> {
    if !crate::license::status(&app).active {
        return Err("Pro is required".to_string());
    }
    let json = std::fs::read_to_string(&path)
        .map_err(|error| format!("Could not read the file: {error}"))?;
    core.import_history(&json)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AndroidPermissionStatus {
    pub notifications_enabled: bool,
    pub battery_optimized: bool,
    pub exact_alarms: bool,
}

#[tauri::command]
pub async fn install_update(
    app: tauri::AppHandle,
    url: String,
    sha256: String,
    version: String,
) -> Result<(), String> {
    crate::updater::install_update(app, url, sha256, version).await
}

#[tauri::command]
pub fn get_android_permissions(app: tauri::AppHandle) -> Result<AndroidPermissionStatus, String> {
    #[cfg(target_os = "android")]
    {
        crate::android::permission_status(&app)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(AndroidPermissionStatus {
            notifications_enabled: true,
            battery_optimized: false,
            exact_alarms: true,
        })
    }
}

#[tauri::command]
pub fn open_android_settings(app: tauri::AppHandle, target: String) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        crate::android::open_settings(&app, &target)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, target);
        Ok(())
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
