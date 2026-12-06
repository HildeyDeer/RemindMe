use std::sync::Arc;

use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Wry,
};

use crate::core::AppCore;
use crate::notifications;
use crate::state::{AppStateDto, ReminderKind};

pub struct TrayMenuState {
    // Держим TrayIcon живым: при потере последнего handle иконка удаляется.
    _tray: TrayIcon<Wry>,
    pause_resume: MenuItem<Wry>,
    water: CheckMenuItem<Wry>,
    stretch: CheckMenuItem<Wry>,
    eyes: CheckMenuItem<Wry>,
}

pub fn setup(app: &AppHandle) -> tauri::Result<()> {
    let core = core(app).expect("AppCore must be managed before the tray is created");
    let settings = core.settings();

    let show = MenuItem::with_id(app, "show", "Показать окно", true, None::<&str>)?;
    let pause_resume = MenuItem::with_id(
        app,
        "pause-resume",
        if settings.paused_all {
            "Продолжить"
        } else {
            "Пауза"
        },
        true,
        None::<&str>,
    )?;
    let water = CheckMenuItem::with_id(
        app,
        "toggle-water",
        "Вода",
        true,
        settings.water.enabled,
        None::<&str>,
    )?;
    let stretch = CheckMenuItem::with_id(
        app,
        "toggle-stretch",
        "Разминка",
        true,
        settings.stretch.enabled,
        None::<&str>,
    )?;
    let eyes = CheckMenuItem::with_id(
        app,
        "toggle-eyes",
        "Глаза",
        true,
        settings.eyes.enabled,
        None::<&str>,
    )?;

    let separator = PredefinedMenuItem::separator(app)?;
    let separator_before_quit = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show,
            &pause_resume,
            &separator,
            &water,
            &stretch,
            &eyes,
            &separator_before_quit,
            &quit,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("remindme-tray")
        .menu(&menu)
        .tooltip("RemindMe")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            handle_menu_event(app, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                notifications::toggle_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let tray = builder.build(app)?;

    app.manage(TrayMenuState {
        _tray: tray,
        pause_resume,
        water,
        stretch,
        eyes,
    });

    Ok(())
}

pub fn update(app: &AppHandle, state: &AppStateDto) {
    let Some(menu) = app.try_state::<TrayMenuState>() else {
        return;
    };

    let _ = menu.pause_resume.set_text(if state.settings.paused_all {
        "Продолжить"
    } else {
        "Пауза"
    });
    let _ = menu.water.set_checked(state.settings.water.enabled);
    let _ = menu.stretch.set_checked(state.settings.stretch.enabled);
    let _ = menu.eyes.set_checked(state.settings.eyes.enabled);
}

fn handle_menu_event(app: &AppHandle, id: &str) {
    match id {
        "show" => notifications::show_main_window(app),
        "pause-resume" => {
            let Some(core) = core(app) else {
                return;
            };
            let result = if core.settings().paused_all {
                core.resume_all()
            } else {
                core.pause_all()
            };
            if let Err(error) = result {
                eprintln!("Ошибка переключения паузы из трея: {error}");
            }
        }
        "toggle-water" => toggle_from_tray(app, ReminderKind::Water),
        "toggle-stretch" => toggle_from_tray(app, ReminderKind::Stretch),
        "toggle-eyes" => toggle_from_tray(app, ReminderKind::Eyes),
        "quit" => {
            if let Some(core) = core(app) {
                core.shutdown();
            }
            app.exit(0);
        }
        _ => {}
    }
}

fn toggle_from_tray(app: &AppHandle, kind: ReminderKind) {
    let Some(core) = core(app) else {
        return;
    };
    let settings = core.settings();
    let enabled = match kind {
        ReminderKind::Water => settings.water.enabled,
        ReminderKind::Stretch => settings.stretch.enabled,
        ReminderKind::Eyes => settings.eyes.enabled,
    };

    if let Err(error) = core.toggle_reminder(kind, !enabled) {
        eprintln!("Ошибка переключения «{}» из трея: {error}", kind.title_ru());
    }
}

fn core(app: &AppHandle) -> Option<Arc<AppCore>> {
    app.try_state::<Arc<AppCore>>()
        .map(|state| Arc::clone(state.inner()))
}
