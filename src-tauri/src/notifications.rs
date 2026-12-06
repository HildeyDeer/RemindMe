use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::state::ReminderKind;

pub fn send_native(app: &AppHandle, kind: ReminderKind) {
    let result = app
        .notification()
        .builder()
        .title(format!("RemindMe · {}", kind.title_ru()))
        .body(kind.message_ru())
        .show();

    if let Err(error) = result {
        eprintln!("Не удалось показать системное уведомление: {error}");
    }
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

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
