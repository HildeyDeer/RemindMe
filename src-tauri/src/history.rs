use std::collections::BTreeMap;

use chrono::{Local, TimeZone, Timelike};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::state::{AppStateDto, ReminderKind};

const HISTORY_FILE: &str = "remindme-history.json";

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct DayStats {
    #[serde(default)]
    pub water_ml: u32,
    #[serde(default)]
    pub portions: u32,
    #[serde(default)]
    pub stretch_done: u32,
    #[serde(default)]
    pub eyes_done: u32,
    #[serde(default)]
    pub reminders_fired: u32,
    #[serde(default)]
    pub water_by_hour: [u32; 24],
}

#[derive(Debug, Default, Serialize, Deserialize)]
pub struct HistoryStore {
    #[serde(default)]
    version: u32,
    #[serde(default)]
    days: BTreeMap<String, DayStats>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsDayDto {
    pub date: String,
    pub water_ml: u32,
    pub goal_ml: u32,
    pub portions: u32,
    pub stretch: u32,
    pub eyes: u32,
    pub fired: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsDto {
    pub pro: bool,
    pub days: u32,
    pub entries: Vec<StatsDayDto>,
    pub total_water_ml: u32,
    pub average_water_ml: u32,
    pub goal_days: u32,
    pub streak: u32,
    pub total_stretch: u32,
    pub total_eyes: u32,
    pub total_fired: u32,
    pub today_water_ml: u32,
    pub today_goal_ml: u32,
    pub today_portions: u32,
    pub hourly: [u32; 24],
}

impl StatsDto {
    pub fn locked(days: u32) -> Self {
        Self {
            pro: false,
            days,
            entries: Vec::new(),
            total_water_ml: 0,
            average_water_ml: 0,
            goal_days: 0,
            streak: 0,
            total_stretch: 0,
            total_eyes: 0,
            total_fired: 0,
            today_water_ml: 0,
            today_goal_ml: 0,
            today_portions: 0,
            hourly: [0; 24],
        }
    }
}

impl HistoryStore {
    pub fn from_json(json: &str) -> Result<Self, String> {
        let mut store: Self = serde_json::from_str(json)
            .map_err(|error| format!("Invalid statistics file: {error}"))?;
        if store.version != 0 && store.version != 1 {
            return Err("Unsupported statistics file version".to_string());
        }
        store.version = 1;
        Ok(store)
    }

    pub fn to_json(&self) -> Result<String, String> {
        serde_json::to_string_pretty(self)
            .map_err(|error| format!("Could not serialize statistics: {error}"))
    }

    pub fn load(app: &AppHandle) -> Self {
        let Some(path) = history_path(app) else {
            return Self::default();
        };
        let Ok(text) = std::fs::read_to_string(path) else {
            return Self::default();
        };
        let mut store: Self = serde_json::from_str(&text).unwrap_or_default();
        store.version = 1;
        store
    }

    pub fn save(&self, app: &AppHandle) -> std::io::Result<()> {
        let Some(path) = history_path(app) else {
            return Err(std::io::Error::other("app data directory is unavailable"));
        };
        let text = serde_json::to_string(self).unwrap_or_default();
        std::fs::write(path, text)
    }

    pub fn track(&mut self, previous: &AppStateDto, current: &AppStateDto) -> bool {
        let mut changed = false;
        let now = current.server_time;
        let day = day_key(now);
        let hour = hour_of(now);

        let water_delta = current
            .water_plan
            .consumed_ml
            .saturating_sub(previous.water_plan.consumed_ml);
        if water_delta > 0 {
            let portions_delta = current
                .water_plan
                .portions_done
                .saturating_sub(previous.water_plan.portions_done);
            let entry = self.days.entry(day.clone()).or_default();
            entry.water_ml = entry.water_ml.saturating_add(water_delta);
            entry.portions = entry.portions.saturating_add(portions_delta.max(1));
            if let Some(value) = entry.water_by_hour.get_mut(hour) {
                *value = value.saturating_add(water_delta);
            }
            changed = true;
        }

        for kind in ReminderKind::ALL {
            let previous_reminder = previous
                .reminders
                .iter()
                .find(|reminder| reminder.kind == kind);
            let current_reminder = current
                .reminders
                .iter()
                .find(|reminder| reminder.kind == kind);
            let (Some(previous_reminder), Some(current_reminder)) =
                (previous_reminder, current_reminder)
            else {
                continue;
            };

            if previous_reminder.activity.is_some() && current_reminder.activity.is_none() {
                match kind {
                    ReminderKind::Water => {}
                    ReminderKind::Stretch => {
                        let entry = self.days.entry(day.clone()).or_default();
                        entry.stretch_done = entry.stretch_done.saturating_add(1);
                        changed = true;
                    }
                    ReminderKind::Eyes => {
                        let entry = self.days.entry(day.clone()).or_default();
                        entry.eyes_done = entry.eyes_done.saturating_add(1);
                        changed = true;
                    }
                }
            }

            if current_reminder.last_fired_at.is_some()
                && current_reminder.last_fired_at != previous_reminder.last_fired_at
            {
                let entry = self.days.entry(day.clone()).or_default();
                entry.reminders_fired = entry.reminders_fired.saturating_add(1);
                changed = true;
            }
        }

        changed
    }

    pub fn stats(&self, days: u32, goal_ml: u32) -> StatsDto {
        let days = days.clamp(1, 90);
        let today = Local::now().date_naive();
        let mut entries = Vec::with_capacity(days as usize);
        let mut total_water = 0u32;
        let mut goal_days = 0u32;
        let mut total_stretch = 0u32;
        let mut total_eyes = 0u32;
        let mut total_fired = 0u32;

        for offset in (0..days).rev() {
            let date = today - chrono::Duration::days(i64::from(offset));
            let key = date.format("%Y-%m-%d").to_string();
            let stats = self.days.get(&key).cloned().unwrap_or_default();
            total_water = total_water.saturating_add(stats.water_ml);
            total_stretch = total_stretch.saturating_add(stats.stretch_done);
            total_eyes = total_eyes.saturating_add(stats.eyes_done);
            total_fired = total_fired.saturating_add(stats.reminders_fired);
            if goal_ml > 0 && stats.water_ml >= goal_ml {
                goal_days = goal_days.saturating_add(1);
            }
            entries.push(StatsDayDto {
                date: key,
                water_ml: stats.water_ml,
                goal_ml,
                portions: stats.portions,
                stretch: stats.stretch_done,
                eyes: stats.eyes_done,
                fired: stats.reminders_fired,
            });
        }

        let today_key = today.format("%Y-%m-%d").to_string();
        let today_stats = self.days.get(&today_key).cloned().unwrap_or_default();
        let mut streak = 0u32;
        for offset in 0..365 {
            let date = today - chrono::Duration::days(i64::from(offset));
            let key = date.format("%Y-%m-%d").to_string();
            let reached = self
                .days
                .get(&key)
                .map(|item| goal_ml > 0 && item.water_ml >= goal_ml)
                .unwrap_or(false);
            if reached {
                streak = streak.saturating_add(1);
            } else if offset == 0 {
                continue;
            } else {
                break;
            }
        }

        StatsDto {
            pro: true,
            days,
            entries,
            total_water_ml: total_water,
            average_water_ml: total_water.checked_div(days).unwrap_or(0),
            goal_days,
            streak,
            total_stretch,
            total_eyes,
            total_fired,
            today_water_ml: today_stats.water_ml,
            today_goal_ml: goal_ml,
            today_portions: today_stats.portions,
            hourly: today_stats.water_by_hour,
        }
    }
}

fn history_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join(HISTORY_FILE))
}

fn day_key(ms: i64) -> String {
    let date = Local
        .timestamp_millis_opt(ms)
        .single()
        .unwrap_or_else(Local::now)
        .date_naive();
    date.format("%Y-%m-%d").to_string()
}

fn hour_of(ms: i64) -> usize {
    Local
        .timestamp_millis_opt(ms)
        .single()
        .map(|time| time.hour() as usize)
        .unwrap_or_else(|| Local::now().hour() as usize)
        .min(23)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_import_roundtrip() {
        let mut store = HistoryStore::default();
        store.days.insert(
            Local::now().format("%Y-%m-%d").to_string(),
            DayStats {
                water_ml: 1_500,
                portions: 6,
                stretch_done: 2,
                eyes_done: 4,
                reminders_fired: 9,
                water_by_hour: [0; 24],
            },
        );
        let json = store.to_json().expect("export");
        let parsed = HistoryStore::from_json(&json).expect("import");
        let stats = parsed.stats(7, 2_000);
        assert_eq!(stats.total_water_ml, 1_500);
        assert_eq!(stats.total_stretch, 2);
        assert_eq!(stats.total_eyes, 4);
    }

    #[test]
    fn invalid_import_is_rejected() {
        assert!(HistoryStore::from_json("not json").is_err());
    }
}
