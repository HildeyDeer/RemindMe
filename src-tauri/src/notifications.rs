use tauri::{AppHandle, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::state::ReminderKind;

/// Возвращает `true`, если системное уведомление удалось отправить.
pub fn send_native(
    app: &AppHandle,
    kind: ReminderKind,
    message: &str,
    sound_enabled: bool,
) -> bool {
    let mut builder = app
        .notification()
        .builder()
        .title(format!("RemindMe · {}", kind.title_ru()))
        .body(message);

    if sound_enabled {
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
