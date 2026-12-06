use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;

pub const MIN_INTERVAL_MINUTES: u32 = 1;
pub const MAX_INTERVAL_MINUTES: u32 = 1_440;
pub const MIN_SNOOZE_MINUTES: u32 = 1;
pub const MAX_SNOOZE_MINUTES: u32 = 1_440;

const STORE_FILE: &str = "remindme-settings.json";
const SETTINGS_KEY: &str = "settings";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderConfig {
    pub enabled: bool,
    pub interval_minutes: u32,
}

impl ReminderConfig {
    pub const fn new(enabled: bool, interval_minutes: u32) -> Self {
        Self {
            enabled,
            interval_minutes,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsDto {
    pub water: ReminderConfig,
    pub stretch: ReminderConfig,
    pub eyes: ReminderConfig,
    pub paused_all: bool,
    pub always_on_top: bool,
    pub show_native_notifications: bool,
    pub show_window_on_reminder: bool,
    pub snooze_minutes: u32,
    pub start_minimized: bool,
}

impl Default for SettingsDto {
    fn default() -> Self {
        Self {
            // Разумные стартовые значения: вода раз в 45 минут,
            // разминка раз в 30 минут, отдых глаз выключен.
            water: ReminderConfig::new(true, 45),
            stretch: ReminderConfig::new(true, 30),
            eyes: ReminderConfig::new(false, 20),
            paused_all: false,
            always_on_top: false,
            show_native_notifications: true,
            show_window_on_reminder: true,
            snooze_minutes: 5,
            start_minimized: false,
        }
    }
}

impl SettingsDto {
    pub fn validate(&self) -> Result<(), String> {
        for (name, config) in [
            ("Вода", &self.water),
            ("Разминка", &self.stretch),
            ("Глаза", &self.eyes),
        ] {
            if !(MIN_INTERVAL_MINUTES..=MAX_INTERVAL_MINUTES).contains(&config.interval_minutes) {
                return Err(format!(
                    "{name}: интервал должен быть от {MIN_INTERVAL_MINUTES} до \
                     {MAX_INTERVAL_MINUTES} минут"
                ));
            }
        }

        if !(MIN_SNOOZE_MINUTES..=MAX_SNOOZE_MINUTES).contains(&self.snooze_minutes) {
            return Err(format!(
                "Отложение: значение должно быть от {MIN_SNOOZE_MINUTES} до \
                 {MAX_SNOOZE_MINUTES} минут"
            ));
        }

        Ok(())
    }
}

pub fn load(app: &AppHandle) -> Result<SettingsDto, String> {
    let store = app
        .store(STORE_FILE)
        .map_err(|error| format!("Не удалось открыть хранилище настроек: {error}"))?;

    let Some(value) = store.get(SETTINGS_KEY) else {
        return Ok(SettingsDto::default());
    };

    let settings: SettingsDto = serde_json::from_value(value)
        .map_err(|error| format!("Файл настроек повреждён: {error}"))?;
    settings.validate()?;
    Ok(settings)
}

pub fn save(app: &AppHandle, settings: &SettingsDto) -> Result<(), String> {
    settings.validate()?;

    let store = app
        .store(STORE_FILE)
        .map_err(|error| format!("Не удалось открыть хранилище настроек: {error}"))?;
    let value = serde_json::to_value(settings)
        .map_err(|error| format!("Не удалось сериализовать настройки: {error}"))?;

    store.set(SETTINGS_KEY, value);
    store
        .save()
        .map_err(|error| format!("Не удалось сохранить настройки: {error}"))
}
