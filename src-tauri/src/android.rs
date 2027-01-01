use std::sync::atomic::{AtomicI64, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::state::{
    AppStateDto, ReminderActivityDto, ReminderKind, ReminderStateDto, ReminderStatusDto,
};

pub struct AndroidBridge(pub tauri::plugin::PluginHandle<tauri::Wry>);

static LAST_SYNC_MS: AtomicI64 = AtomicI64::new(0);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AndroidTimerPayload {
    title: String,
    body: String,
    phase: &'static str,
    kind: String,
    remaining_seconds: u64,
    due_at_ms: i64,
    paused: bool,
    active: bool,
    alert: bool,
    primary_action: &'static str,
    primary_label: String,
    snooze_minutes: u32,
    language: &'static str,
    sound_enabled: bool,
    water_consumed_ml: u32,
    water_target_ml: u32,
}

pub fn plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri::plugin::Builder::new("remindme-native")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.remindme.desktop", "ReminderPlugin")?;
            app.manage(AndroidBridge(handle));
            Ok(())
        })
        .build()
}

pub fn sync(app: &AppHandle, state: &AppStateDto, alert: bool, force: bool) {
    // A notification action is waiting for the webview to consume it. Do not
    // overwrite the optimistic state that the service already shows in the shade.
    if let Ok(dir) = app.path().app_data_dir() {
        if dir.join("pending-action.json").exists() {
            return;
        }
    }

    let now = state.server_time;
    if !force && now.saturating_sub(LAST_SYNC_MS.load(Ordering::Relaxed)) < 5_000 {
        return;
    }
    LAST_SYNC_MS.store(now, Ordering::Relaxed);

    let Some(bridge) = app.try_state::<AndroidBridge>() else {
        return;
    };
    let payload = build_payload(state, alert);
    if let Err(error) = bridge
        .0
        .run_mobile_plugin::<serde_json::Value>("update", payload)
    {
        eprintln!("Не удалось обновить Android-уведомление: {error}");
    }
}

pub fn take_pending_action(app: &AppHandle) -> Option<serde_json::Value> {
    let path = app.path().app_data_dir().ok()?.join("pending-action.json");
    let text = std::fs::read_to_string(&path).ok()?;
    let _ = std::fs::remove_file(&path);
    serde_json::from_str(&text).ok()
}

pub fn permission_status(
    app: &AppHandle,
) -> Result<crate::commands::AndroidPermissionStatus, String> {
    let bridge = app
        .try_state::<AndroidBridge>()
        .ok_or_else(|| "Android bridge is unavailable".to_string())?;
    bridge
        .0
        .run_mobile_plugin::<crate::commands::AndroidPermissionStatus>(
            "permissionStatus",
            serde_json::json!({}),
        )
        .map_err(|error| error.to_string())
}

pub fn open_settings(app: &AppHandle, target: &str) -> Result<(), String> {
    let command = match target {
        "notifications" => "openNotificationSettings",
        "battery" => "openBatterySettings",
        "exact-alarms" => "openExactAlarmSettings",
        _ => return Err("Unknown Android settings target".to_string()),
    };
    let bridge = app
        .try_state::<AndroidBridge>()
        .ok_or_else(|| "Android bridge is unavailable".to_string())?;
    bridge
        .0
        .run_mobile_plugin::<serde_json::Value>(command, serde_json::json!({}))
        .map(|_| ())
        .map_err(|error| error.to_string())
}

pub fn install_update(
    app: &AppHandle,
    url: &str,
    sha256: &str,
    version: &str,
) -> Result<(), String> {
    let bridge = app
        .try_state::<AndroidBridge>()
        .ok_or_else(|| "Android bridge is unavailable".to_string())?;
    bridge
        .0
        .run_mobile_plugin::<serde_json::Value>(
            "installUpdate",
            serde_json::json!({
                "url": url,
                "sha256": sha256,
                "version": version
            }),
        )
        .map(|_| ())
        .map_err(|error| error.to_string())
}

fn build_payload(state: &AppStateDto, alert: bool) -> AndroidTimerPayload {
    let en = state.settings.language.is_en();
    let paused = state.settings.paused_all;
    let water_consumed_ml = state.water_plan.consumed_ml;
    let water_target_ml = state.water_plan.target_ml;

    let activity = state.reminders.iter().find_map(|reminder| {
        reminder
            .activity
            .as_ref()
            .filter(|activity| activity.remaining_seconds > 0)
            .map(|activity| (reminder, activity))
    });

    let nearest = state
        .reminders
        .iter()
        .filter(|reminder| reminder.enabled)
        .filter(|reminder| !matches!(reminder.status, ReminderStatusDto::Disabled))
        .filter_map(|reminder| {
            reminder
                .remaining_seconds
                .map(|seconds| (reminder, seconds))
        })
        .min_by_key(|(_, seconds)| *seconds);

    // After the user taps "+5 min" the shade should keep showing the snoozed
    // reminder instead of jumping to another timer that happens to be sooner.
    let snoozed = state
        .reminders
        .iter()
        .filter(|reminder| reminder.enabled)
        .filter(|reminder| matches!(reminder.status, ReminderStatusDto::Snoozed))
        .filter_map(|reminder| {
            reminder
                .remaining_seconds
                .map(|seconds| (reminder, seconds))
        })
        .min_by_key(|(_, seconds)| *seconds);
    let nearest = snoozed.or(nearest);

    if let Some((reminder, activity)) = activity {
        return payload_for(
            state,
            reminder,
            activity,
            alert,
            paused,
            water_consumed_ml,
            water_target_ml,
            en,
        );
    }

    if paused {
        let (kind, remaining_seconds, due_at_ms) = nearest
            .map(|(reminder, seconds)| {
                (
                    reminder.kind,
                    seconds,
                    state.server_time.saturating_add((seconds as i64) * 1_000),
                )
            })
            .unwrap_or((ReminderKind::Water, 0, state.server_time));
        return AndroidTimerPayload {
            title: if en { "Paused" } else { "Пауза" }.to_string(),
            body: if en {
                "Timers are paused"
            } else {
                "Таймеры приостановлены"
            }
            .to_string(),
            phase: "paused",
            kind: kind_key(kind).to_string(),
            remaining_seconds,
            due_at_ms,
            paused: true,
            active: nearest.is_some(),
            alert,
            primary_action: "toggle-pause",
            primary_label: if en { "Resume" } else { "Продолжить" }.to_string(),
            snooze_minutes: state.settings.snooze_minutes,
            language: language_key(state),
            sound_enabled: state.settings.sound_enabled,
            water_consumed_ml,
            water_target_ml,
        };
    }

    if let Some((reminder, remaining_seconds)) = nearest {
        let primary_label = match reminder.kind {
            ReminderKind::Water => {
                if en {
                    "Drink"
                } else {
                    "Выпил"
                }
            }
            ReminderKind::Stretch | ReminderKind::Eyes => {
                if en {
                    "Done"
                } else {
                    "Сделал"
                }
            }
        };
        return AndroidTimerPayload {
            title: reminder.label.clone(),
            body: if en {
                "Next reminder"
            } else {
                "До следующего напоминания"
            }
            .to_string(),
            phase: "active",
            kind: kind_key(reminder.kind).to_string(),
            remaining_seconds,
            due_at_ms: reminder.next_due_at.unwrap_or_else(|| {
                state
                    .server_time
                    .saturating_add((remaining_seconds as i64) * 1_000)
            }),
            paused: false,
            active: true,
            alert,
            primary_action: "complete",
            primary_label: primary_label.to_string(),
            snooze_minutes: state.settings.snooze_minutes,
            language: language_key(state),
            sound_enabled: state.settings.sound_enabled,
            water_consumed_ml,
            water_target_ml,
        };
    }

    AndroidTimerPayload {
        title: "RemindMe".to_string(),
        body: if en {
            "All reminders are off"
        } else {
            "Все напоминания выключены"
        }
        .to_string(),
        phase: "off",
        kind: "water".to_string(),
        remaining_seconds: 0,
        due_at_ms: state.server_time,
        paused,
        active: false,
        alert: false,
        primary_action: "open",
        primary_label: if en { "Open" } else { "Открыть" }.to_string(),
        snooze_minutes: state.settings.snooze_minutes,
        language: language_key(state),
        sound_enabled: state.settings.sound_enabled,
        water_consumed_ml,
        water_target_ml,
    }
}

fn payload_for(
    state: &AppStateDto,
    reminder: &ReminderStateDto,
    activity: &ReminderActivityDto,
    alert: bool,
    paused: bool,
    water_consumed_ml: u32,
    water_target_ml: u32,
    en: bool,
) -> AndroidTimerPayload {
    AndroidTimerPayload {
        title: reminder.label.clone(),
        body: activity.instruction.clone(),
        phase: "activity",
        kind: kind_key(reminder.kind).to_string(),
        remaining_seconds: activity.remaining_seconds,
        due_at_ms: activity.ends_at_ms,
        paused,
        active: true,
        alert,
        primary_action: "complete",
        primary_label: if en { "Done" } else { "Готово" }.to_string(),
        snooze_minutes: state.settings.snooze_minutes,
        language: language_key(state),
        sound_enabled: state.settings.sound_enabled,
        water_consumed_ml,
        water_target_ml,
    }
}

fn language_key(state: &AppStateDto) -> &'static str {
    if state.settings.language.is_en() {
        "en"
    } else {
        "ru"
    }
}

fn kind_key(kind: ReminderKind) -> &'static str {
    match kind {
        ReminderKind::Water => "water",
        ReminderKind::Stretch => "stretch",
        ReminderKind::Eyes => "eyes",
    }
}
