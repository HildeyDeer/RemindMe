#[cfg(not(target_os = "android"))]
use std::path::PathBuf;
#[cfg(not(target_os = "android"))]
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};
#[cfg(not(target_os = "android"))]
use tauri_plugin_notification::NotificationExt;

use crate::settings::Language;
use crate::state::ReminderKind;

/// Возвращает `true`, если системное уведомление удалось отправить.
pub fn send_native(
    app: &AppHandle,
    kind: ReminderKind,
    message: &str,
    sound_enabled: bool,
    language: Language,
) -> bool {
    // On Android the foreground notification service owns the reminder
    // notification so it can show the live timer and action buttons.
    #[cfg(target_os = "android")]
    {
        let _ = (app, kind, message, sound_enabled, language);
        return true;
    }

    #[cfg(not(target_os = "android"))]
    {
        let mut builder = app
            .notification()
            .builder()
            .title(format!("RemindMe · {}", kind.title(language)))
            .body(message);

        if let Some(icon) = notification_icon(app) {
            builder = builder.icon(icon.to_string_lossy().to_string());
        }
        if sound_enabled && !cfg!(target_os = "android") {
            builder = builder.sound(notification_sound_name());
        }

        match builder.show() {
            Ok(()) => true,
            Err(error) => {
                eprintln!("Не удалось показать системное уведомление: {error}");
                false
            }
        }
    }
}

#[cfg(not(target_os = "android"))]
fn notification_icon(app: &AppHandle) -> Option<PathBuf> {
    let packaged = app
        .path()
        .resolve("icons/128x128.png", BaseDirectory::Resource)
        .ok()
        .filter(|path| path.exists());
    if packaged.is_some() {
        return packaged;
    }

    // Tauri dev не всегда успевает скопировать resources в целевую папку.
    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("icons/128x128.png");
    dev_path.exists().then_some(dev_path)
}

#[cfg(not(target_os = "android"))]
fn notification_sound_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "Default"
    } else if cfg!(target_os = "macos") {
        "Glass"
    } else {
        "message-new-instant"
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        #[cfg(desktop)]
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg(desktop)]
pub fn toggle_main_window(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };

    let visible = window.is_visible().unwrap_or(false);
    let minimized = window.is_minimized().unwrap_or(false);

    if visible && !minimized {
        let _ = window.hide();
    } else {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
