use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_store::StoreExt;

use crate::state::WaterPlan;

pub const MIN_INTERVAL_MINUTES: u32 = 1;
pub const MAX_INTERVAL_MINUTES: u32 = 1_440;
pub const MIN_SNOOZE_MINUTES: u32 = 1;
pub const MAX_SNOOZE_MINUTES: u32 = 1_440;
pub const MIN_BOTTLE_ML: u32 = 250;
pub const MAX_BOTTLE_ML: u32 = 2_000;
pub const DEFAULT_BOTTLE_ML: u32 = 500;

const STORE_FILE: &str = "remindme-settings.json";
const SETTINGS_KEY: &str = "settings";
const WATER_PLAN_KEY: &str = "waterPlan";

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ColorTheme {
    #[default]
    Graphite,
    Forest,
    Plum,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language {
    #[default]
    Ru,
    En,
}

impl Language {
    pub const fn is_en(self) -> bool {
        matches!(self, Self::En)
    }

    pub const fn window_title(self) -> &'static str {
        if self.is_en() {
            "RemindMe — health reminders"
        } else {
            "RemindMe — напоминания о здоровье"
        }
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WorkdayStartMode {
    AppStart,
    #[default]
    Fixed,
}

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
#[serde(rename_all = "camelCase", default)]
pub struct SettingsDto {
    pub water: ReminderConfig,
    pub stretch: ReminderConfig,
    pub eyes: ReminderConfig,
    #[serde(default)]
    pub language: Language,
    pub paused_all: bool,
    pub always_on_top: bool,
    pub show_native_notifications: bool,
    pub show_window_on_reminder: bool,
    pub sound_enabled: bool,
    pub color_theme: ColorTheme,
    pub show_tutorial_on_start: bool,
    pub snooze_minutes: u32,
    pub bottle_volume_ml: u32,
    #[serde(default)]
    pub workday_start_mode: WorkdayStartMode,
    #[serde(default = "default_workday_start_minutes")]
    pub workday_start_minutes: u32,
    #[serde(default = "default_workday_end_minutes")]
    pub workday_end_minutes: u32,
    #[serde(default)]
    pub daily_water_limit_ml: Option<u32>,
    pub start_minimized: bool,
}

fn default_workday_start_minutes() -> u32 {
    10 * 60
}

fn default_workday_end_minutes() -> u32 {
    18 * 60
}

impl Default for SettingsDto {
    fn default() -> Self {
        Self {
            // Ориентиры из общих рекомендаций:
            // вода — 200 мл каждый час в течение рабочего дня;
            // разминка — короткий перерыв каждые 45 минут;
            // глаза — правило 20–20–20.
            water: ReminderConfig::new(true, 60),
            stretch: ReminderConfig::new(true, 45),
            eyes: ReminderConfig::new(false, 20),
            language: Language::Ru,
            paused_all: false,
            always_on_top: false,
            show_native_notifications: true,
            show_window_on_reminder: true,
            sound_enabled: true,
            color_theme: ColorTheme::Graphite,
            show_tutorial_on_start: true,
            snooze_minutes: 5,
            bottle_volume_ml: DEFAULT_BOTTLE_ML,
            workday_start_mode: WorkdayStartMode::Fixed,
            workday_start_minutes: default_workday_start_minutes(),
            workday_end_minutes: default_workday_end_minutes(),
            daily_water_limit_ml: None,
            start_minimized: false,
        }
    }
}

impl SettingsDto {
    pub fn validate(&self) -> Result<(), String> {
        let en = self.language.is_en();
        for (name_ru, name_en, config) in [
            ("Вода", "Water", &self.water),
            ("Разминка", "Stretch", &self.stretch),
            ("Глаза", "Eyes", &self.eyes),
        ] {
            if !(MIN_INTERVAL_MINUTES..=MAX_INTERVAL_MINUTES).contains(&config.interval_minutes) {
                return Err(if en {
                    format!(
                        "{name_en}: interval must be between {MIN_INTERVAL_MINUTES} and \
                         {MAX_INTERVAL_MINUTES} minutes"
                    )
                } else {
                    format!(
                        "{name_ru}: интервал должен быть от {MIN_INTERVAL_MINUTES} до \
                         {MAX_INTERVAL_MINUTES} минут"
                    )
                });
            }
        }

        if !(MIN_SNOOZE_MINUTES..=MAX_SNOOZE_MINUTES).contains(&self.snooze_minutes) {
            return Err(if en {
                format!(
                    "Snooze: value must be between {MIN_SNOOZE_MINUTES} and \
                     {MAX_SNOOZE_MINUTES} minutes"
                )
            } else {
                format!(
                    "Отложение: значение должно быть от {MIN_SNOOZE_MINUTES} до \
                     {MAX_SNOOZE_MINUTES} минут"
                )
            });
        }

        if !(MIN_BOTTLE_ML..=MAX_BOTTLE_ML).contains(&self.bottle_volume_ml) {
            return Err(if en {
                format!("Bottle volume must be between {MIN_BOTTLE_ML} and {MAX_BOTTLE_ML} ml")
            } else {
                format!("Объём бутылки должен быть от {MIN_BOTTLE_ML} до {MAX_BOTTLE_ML} мл")
            });
        }

        if self.workday_start_minutes >= 24 * 60 || self.workday_end_minutes > 24 * 60 {
            return Err(if en {
                "Workday time is invalid".into()
            } else {
                "Время рабочего дня указано неверно".into()
            });
        }
        if self.workday_start_mode == WorkdayStartMode::Fixed
            && self.workday_end_minutes <= self.workday_start_minutes
        {
            return Err(if en {
                "Workday end must be later than start".into()
            } else {
                "Конец рабочего дня должен быть позже начала".into()
            });
        }
        if let Some(limit) = self.daily_water_limit_ml {
            if !(100..=10_000).contains(&limit) {
                return Err(if en {
                    "Daily water limit must be between 100 and 10,000 ml".into()
                } else {
                    "Дневной лимит воды должен быть от 100 до 10 000 мл".into()
                });
            }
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

pub fn load_water_plan(app: &AppHandle) -> Option<WaterPlan> {
    let store = app.store(STORE_FILE).ok()?;
    store
        .get(WATER_PLAN_KEY)
        .and_then(|value| serde_json::from_value(value).ok())
}

pub fn save_water_plan(app: &AppHandle, plan: &WaterPlan) -> Result<(), String> {
    let store = app
        .store(STORE_FILE)
        .map_err(|error| format!("Не удалось открыть хранилище воды: {error}"))?;
    let value = serde_json::to_value(plan)
        .map_err(|error| format!("Не удалось сериализовать план воды: {error}"))?;
    store.set(WATER_PLAN_KEY, value);
    store
        .save()
        .map_err(|error| format!("Не удалось сохранить план воды: {error}"))
}

#[cfg(test)]
mod tests {
    use super::{Language, SettingsDto, WorkdayStartMode};

    #[test]
    fn legacy_settings_without_workday_fields_are_migrated() {
        let settings: SettingsDto = serde_json::from_str(
            r#"{
                "water": { "enabled": true, "intervalMinutes": 60 },
                "stretch": { "enabled": true, "intervalMinutes": 45 },
                "eyes": { "enabled": false, "intervalMinutes": 20 },
                "pausedAll": false,
                "alwaysOnTop": false,
                "showNativeNotifications": true,
                "showWindowOnReminder": true,
                "soundEnabled": true,
                "colorTheme": "graphite",
                "showTutorialOnStart": true,
                "snoozeMinutes": 5,
                "bottleVolumeMl": 500,
                "startMinimized": false
            }"#,
        )
        .expect("settings from the previous version must stay readable");

        assert_eq!(settings.workday_start_mode, WorkdayStartMode::Fixed);
        assert_eq!(settings.workday_start_minutes, 10 * 60);
        assert_eq!(settings.workday_end_minutes, 18 * 60);
        assert_eq!(settings.daily_water_limit_ml, None);
        assert_eq!(settings.language, Language::Ru);
    }

    #[test]
    fn app_start_mode_ignores_the_fixed_start_time() {
        let mut settings = SettingsDto {
            workday_start_mode: WorkdayStartMode::AppStart,
            workday_start_minutes: 10 * 60,
            workday_end_minutes: 8 * 60,
            ..SettingsDto::default()
        };
        assert!(settings.validate().is_ok());

        settings.workday_start_mode = WorkdayStartMode::Fixed;
        assert!(settings.validate().is_err());
    }
}
