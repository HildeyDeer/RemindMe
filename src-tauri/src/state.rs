use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::{Days, Local, NaiveDate, NaiveTime, TimeZone};
use serde::{Deserialize, Serialize};

use crate::settings::{
    Language, ReminderConfig, SettingsDto, WorkdayStartMode, MAX_INTERVAL_MINUTES,
    MAX_SNOOZE_MINUTES, MIN_INTERVAL_MINUTES, MIN_SNOOZE_MINUTES,
};

/// Короткие практики после сигнала. Длительности выбраны из общих
/// рекомендаций, а не из произвольных значений:
/// - глаза: правило 20–20–20 (20 секунд взгляда вдаль);
/// - разминка: 2 минуты движения;
/// - вода: около минуты на спокойную порцию.
pub const WATER_ACTIVITY_SECONDS: u32 = 60;
pub const STRETCH_ACTIVITY_SECONDS: u32 = 120;
pub const EYES_ACTIVITY_SECONDS: u32 = 20;

/// Ориентир для одной порции воды: 150–250 мл.
/// Берём около 40% бутылки, но не выходим за эти пределы.
pub const MIN_WATER_PORTION_ML: u32 = 150;
pub const MAX_WATER_PORTION_ML: u32 = 250;
/// Ориентировочный объём одного спокойного глотка.
pub const WATER_SIP_ML: u32 = 25;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReminderKind {
    Water,
    Stretch,
    Eyes,
}

impl ReminderKind {
    pub const ALL: [Self; 3] = [Self::Water, Self::Stretch, Self::Eyes];

    pub const fn title(self, language: Language) -> &'static str {
        if language.is_en() {
            match self {
                Self::Water => "Water",
                Self::Stretch => "Stretch",
                Self::Eyes => "Eyes",
            }
        } else {
            match self {
                Self::Water => "Вода",
                Self::Stretch => "Разминка",
                Self::Eyes => "Глаза",
            }
        }
    }

    pub const fn activity_duration_seconds(self) -> u32 {
        match self {
            Self::Water => WATER_ACTIVITY_SECONDS,
            Self::Stretch => STRETCH_ACTIVITY_SECONDS,
            Self::Eyes => EYES_ACTIVITY_SECONDS,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TimerMode {
    Regular,
    Snoozed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PauseReason {
    Global,
    Individual,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ReminderPhase {
    Active {
        due_at_ms: i64,
    },
    Snoozed {
        due_at_ms: i64,
    },
    Paused {
        remaining_ms: i64,
        mode: TimerMode,
        reason: PauseReason,
    },
    Disabled,
}

#[derive(Debug, Clone)]
pub struct ActivitySession {
    pub ends_at_ms: i64,
    pub duration_seconds: u32,
    pub water_portion_ml: Option<u32>,
    pub water_refill_due: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WaterPlan {
    day: String,
    started_at_ms: i64,
    bottle_volume_ml: u32,
    consumed_today_ml: u32,
    bottle_consumed_ml: u32,
    refill_due: bool,
}

impl WaterPlan {
    fn new(settings: &SettingsDto, now_ms: i64) -> Self {
        Self {
            day: local_day_key(now_ms),
            started_at_ms: workday_start_ms(settings, now_ms),
            bottle_volume_ml: settings.bottle_volume_ml,
            consumed_today_ml: 0,
            bottle_consumed_ml: 0,
            refill_due: false,
        }
    }

    fn ensure_current(&mut self, settings: &SettingsDto, now_ms: i64) {
        if self.bottle_volume_ml == 0 || self.day != local_day_key(now_ms) {
            *self = Self::new(settings, now_ms);
            return;
        }
        if settings.workday_start_mode == WorkdayStartMode::Fixed {
            self.started_at_ms = workday_start_ms(settings, now_ms);
        }
        if self.started_at_ms == 0 {
            self.started_at_ms = now_ms;
        }
        if self.bottle_volume_ml != settings.bottle_volume_ml {
            self.bottle_volume_ml = settings.bottle_volume_ml;
            self.bottle_consumed_ml = self.bottle_consumed_ml.min(self.bottle_volume_ml);
        }
        if self.consumed_today_ml >= target_ml(settings) {
            self.refill_due = false;
        }
    }

    fn remaining_target_ml(&self, settings: &SettingsDto) -> u32 {
        target_ml(settings).saturating_sub(self.consumed_today_ml)
    }

    fn next_portion_ml(&self, settings: &SettingsDto) -> u32 {
        water_portion_ml(settings.bottle_volume_ml).min(self.remaining_target_ml(settings))
    }

    fn ensure_portion_capacity(&mut self, settings: &SettingsDto, portion_ml: u32) {
        if settings.daily_water_limit_ml.is_none() || self.refill_due {
            return;
        }
        let bottle_left = self
            .bottle_volume_ml
            .saturating_sub(self.bottle_consumed_ml);
        if bottle_left < portion_ml && self.consumed_today_ml < target_ml(settings) {
            self.refill_due = true;
        }
    }

    fn add_portion(&mut self, portion_ml: u32, settings: &SettingsDto, _now_ms: i64) {
        let remaining = self.remaining_target_ml(settings);
        let actual = portion_ml.min(remaining);
        if actual == 0 {
            return;
        }

        if settings.daily_water_limit_ml.is_some() {
            if self.refill_due {
                self.refill_due = false;
                self.bottle_consumed_ml = 0;
            }
            self.bottle_consumed_ml = self
                .bottle_consumed_ml
                .saturating_add(actual)
                .min(self.bottle_volume_ml);
            if self.bottle_consumed_ml >= self.bottle_volume_ml
                && self.consumed_today_ml + actual < target_ml(settings)
            {
                self.refill_due = true;
            }
        } else {
            self.bottle_consumed_ml = self
                .consumed_today_ml
                .saturating_add(actual)
                .min(self.bottle_volume_ml);
        }

        self.consumed_today_ml = self.consumed_today_ml.saturating_add(actual);
        if self.consumed_today_ml >= target_ml(settings) {
            self.refill_due = false;
        }
    }

    fn next_due(&self, settings: &SettingsDto, now_ms: i64) -> i64 {
        if self.remaining_target_ml(settings) == 0 {
            return next_workday_start_ms(settings, now_ms);
        }

        let end = workday_end_ms(settings, now_ms);
        if now_ms >= end {
            return next_workday_start_ms(settings, now_ms);
        }

        let start = match settings.workday_start_mode {
            WorkdayStartMode::Fixed => workday_start_ms(settings, now_ms),
            WorkdayStartMode::AppStart => self.started_at_ms,
        };
        if now_ms < start {
            return start;
        }

        let base_portion = water_portion_ml(settings.bottle_volume_ml).max(1);
        let portions = self.remaining_target_ml(settings).div_ceil(base_portion);
        let interval = ((end - now_ms) / i64::from(portions)).max(60_000);
        (now_ms + interval).min(end)
    }

    fn dto(&self, settings: &SettingsDto, now_ms: i64) -> WaterPlanDto {
        let bottle_volume_ml = settings.bottle_volume_ml;
        let target_ml = target_ml(settings);
        let remaining_ml = target_ml.saturating_sub(self.consumed_today_ml);
        let base_portion = water_portion_ml(bottle_volume_ml).max(1);
        let portion_ml = if remaining_ml > 0 {
            base_portion.min(remaining_ml)
        } else {
            0
        };
        let end = workday_end_ms(settings, now_ms);
        let start = match settings.workday_start_mode {
            WorkdayStartMode::Fixed => workday_start_ms(settings, now_ms),
            WorkdayStartMode::AppStart => self.started_at_ms,
        };
        let next_due_at = self.next_due(settings, now_ms);
        let finished = remaining_ml == 0;
        let interval_minutes = if remaining_ml == 0 || now_ms >= end {
            0
        } else {
            let effective_start = now_ms.max(start);
            let portions = remaining_ml.div_ceil(base_portion);
            ((end - effective_start).max(0) / 60_000 / i64::from(portions)).max(1) as u32
        };
        let estimated_finish_at = if finished {
            now_ms
        } else if now_ms < end {
            end
        } else {
            next_workday_end_ms(settings, now_ms)
        };
        let bottle_remaining_ml = if self.refill_due {
            0
        } else {
            bottle_volume_ml.saturating_sub(self.bottle_consumed_ml)
        };

        WaterPlanDto {
            bottle_volume_ml,
            target_ml,
            portion_ml,
            consumed_ml: self.consumed_today_ml.min(target_ml),
            remaining_ml,
            bottle_remaining_ml,
            portions_done: if self.consumed_today_ml == 0 {
                0
            } else {
                self.consumed_today_ml.div_ceil(base_portion)
            },
            portions_total: target_ml.div_ceil(base_portion),
            next_due_at,
            interval_minutes,
            workday_start_at: start,
            workday_end_at: end,
            estimated_finish_at,
            finishes_today: finished || now_ms < end,
            finished,
            refill_due: self.refill_due,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WaterPlanDto {
    pub bottle_volume_ml: u32,
    pub target_ml: u32,
    pub portion_ml: u32,
    pub consumed_ml: u32,
    pub remaining_ml: u32,
    pub bottle_remaining_ml: u32,
    pub portions_done: u32,
    pub portions_total: u32,
    pub next_due_at: i64,
    pub interval_minutes: u32,
    pub workday_start_at: i64,
    pub workday_end_at: i64,
    pub estimated_finish_at: i64,
    pub finishes_today: bool,
    pub finished: bool,
    pub refill_due: bool,
}

fn target_ml(settings: &SettingsDto) -> u32 {
    settings
        .daily_water_limit_ml
        .unwrap_or(settings.bottle_volume_ml)
}

fn local_day_key(timestamp_ms: i64) -> String {
    local_datetime(timestamp_ms).format("%Y-%m-%d").to_string()
}

fn local_datetime(timestamp_ms: i64) -> chrono::DateTime<Local> {
    Local
        .timestamp_millis_opt(timestamp_ms)
        .single()
        .unwrap_or_else(Local::now)
}

fn local_ms_at(day: NaiveDate, minutes: u32) -> i64 {
    if minutes >= 24 * 60 {
        return local_ms_at(day + Days::new(1), 0);
    }
    let time = NaiveTime::from_num_seconds_from_midnight_opt(minutes * 60, 0)
        .unwrap_or_else(|| NaiveTime::from_hms_opt(0, 0, 0).expect("valid midnight"));
    Local
        .from_local_datetime(&day.and_time(time))
        .earliest()
        .map(|value| value.timestamp_millis())
        .unwrap_or_else(|| local_datetime(0).timestamp_millis())
}

fn workday_start_ms(settings: &SettingsDto, now_ms: i64) -> i64 {
    match settings.workday_start_mode {
        WorkdayStartMode::Fixed => local_ms_at(
            local_datetime(now_ms).date_naive(),
            settings.workday_start_minutes,
        ),
        WorkdayStartMode::AppStart => now_ms,
    }
}

fn workday_end_ms(settings: &SettingsDto, now_ms: i64) -> i64 {
    local_ms_at(
        local_datetime(now_ms).date_naive(),
        settings.workday_end_minutes,
    )
}

fn next_workday_start_ms(settings: &SettingsDto, now_ms: i64) -> i64 {
    local_ms_at(
        local_datetime(now_ms).date_naive() + Days::new(1),
        settings.workday_start_minutes,
    )
}

fn next_workday_end_ms(settings: &SettingsDto, now_ms: i64) -> i64 {
    local_ms_at(
        local_datetime(now_ms).date_naive() + Days::new(1),
        settings.workday_end_minutes,
    )
}

#[derive(Debug, Clone)]
pub struct ReminderRuntime {
    pub phase: ReminderPhase,
    pub last_fired_at: Option<i64>,
    pub activity: Option<ActivitySession>,
    /// Поколение задачи-таймера. Любое изменение расписания увеличивает его,
    /// поэтому устаревшая tokio-задача не сможет сработать.
    pub generation: u64,
}

impl ReminderRuntime {
    fn new(phase: ReminderPhase) -> Self {
        Self {
            phase,
            last_fired_at: None,
            activity: None,
            generation: 1,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TimerSpec {
    pub kind: ReminderKind,
    pub generation: u64,
    pub due_at_ms: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ReminderStatusDto {
    Active,
    Snoozed,
    Paused,
    Disabled,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PauseReasonDto {
    Global,
    Individual,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderActivityDto {
    pub duration_seconds: u32,
    pub remaining_seconds: u64,
    pub ends_at_ms: i64,
    pub instruction: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderStateDto {
    pub kind: ReminderKind,
    pub label: String,
    pub enabled: bool,
    pub interval_minutes: u32,
    pub status: ReminderStatusDto,
    pub pause_reason: Option<PauseReasonDto>,
    pub next_due_at: Option<i64>,
    pub snoozed_until: Option<i64>,
    pub remaining_seconds: Option<u64>,
    pub last_fired_at: Option<i64>,
    pub activity: Option<ReminderActivityDto>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStateDto {
    pub settings: SettingsDto,
    pub reminders: Vec<ReminderStateDto>,
    pub water_plan: WaterPlanDto,
    pub server_time: i64,
    pub revision: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReminderFiredDto {
    pub kind: ReminderKind,
    pub fired_at: i64,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemainingSecondsDto {
    pub water: Option<u64>,
    pub stretch: Option<u64>,
    pub eyes: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerTickDto {
    pub server_time: i64,
    pub remaining_seconds: RemainingSecondsDto,
    pub activity_remaining_seconds: RemainingSecondsDto,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct FireOutcome {
    pub fired_at: i64,
    pub next_due_at: i64,
}

#[derive(Debug, Clone)]
pub struct RuntimeState {
    pub settings: SettingsDto,
    reminders: HashMap<ReminderKind, ReminderRuntime>,
    water_plan: WaterPlan,
    revision: u64,
}

impl RuntimeState {
    #[cfg(test)]
    pub fn new(settings: SettingsDto, now_ms: i64) -> Self {
        Self::with_water_plan(settings, None, now_ms)
    }

    pub fn with_water_plan(
        settings: SettingsDto,
        water_plan: Option<WaterPlan>,
        now_ms: i64,
    ) -> Self {
        let mut water_plan = water_plan.unwrap_or_else(|| WaterPlan::new(&settings, now_ms));
        water_plan.ensure_current(&settings, now_ms);

        let mut reminders = HashMap::with_capacity(ReminderKind::ALL.len());

        for kind in ReminderKind::ALL {
            let config = settings_config(&settings, kind);
            let phase = if !config.enabled {
                ReminderPhase::Disabled
            } else if settings.paused_all {
                ReminderPhase::Paused {
                    remaining_ms: interval_ms(config.interval_minutes),
                    mode: TimerMode::Regular,
                    reason: PauseReason::Global,
                }
            } else {
                let due_at_ms = if kind == ReminderKind::Water {
                    water_plan.next_due(&settings, now_ms)
                } else {
                    now_ms.saturating_add(interval_ms(config.interval_minutes))
                };
                ReminderPhase::Active { due_at_ms }
            };

            reminders.insert(kind, ReminderRuntime::new(phase));
        }

        Self {
            settings,
            reminders,
            water_plan,
            revision: 1,
        }
    }

    pub fn settings(&self) -> &SettingsDto {
        &self.settings
    }

    fn is_en(&self) -> bool {
        self.settings.language.is_en()
    }

    fn disabled_error(&self, kind: ReminderKind) -> String {
        if self.is_en() {
            format!(
                "“{}” is disabled in settings",
                kind.title(self.settings.language)
            )
        } else {
            format!(
                "«{}» выключено в настройках",
                kind.title(self.settings.language)
            )
        }
    }

    fn not_found_error(&self) -> String {
        if self.is_en() {
            "Reminder not found".into()
        } else {
            "Напоминание не найдено".into()
        }
    }

    pub fn water_plan(&self) -> &WaterPlan {
        &self.water_plan
    }

    #[cfg(test)]
    pub fn ensure_water_day(&mut self, now_ms: i64) {
        self.water_plan.ensure_current(&self.settings, now_ms);
    }

    pub fn config(&self, kind: ReminderKind) -> &ReminderConfig {
        settings_config(&self.settings, kind)
    }

    pub fn reminder_message(&self, kind: ReminderKind) -> String {
        if kind == ReminderKind::Water {
            let portion = self.water_plan.next_portion_ml(&self.settings);
            if self.water_plan.refill_due {
                return if self.is_en() {
                    "Time to refill the bottle and keep drinking water".to_string()
                } else {
                    "Пора наполнить бутылку и продолжить пить воду".to_string()
                };
            }
            if portion == 0 {
                return if self.is_en() {
                    "Daily water goal is complete".to_string()
                } else {
                    "Дневная норма воды выполнена".to_string()
                };
            }
        }
        reminder_message(kind, &self.settings)
    }

    pub fn snapshot(&self, now_ms: i64) -> AppStateDto {
        let reminders = ReminderKind::ALL
            .iter()
            .copied()
            .map(|kind| self.reminder_dto(kind, now_ms))
            .collect();
        let mut water_plan = self.water_plan.clone();
        water_plan.ensure_current(&self.settings, now_ms);
        let water_plan = water_plan.dto(&self.settings, now_ms);

        AppStateDto {
            settings: self.settings.clone(),
            reminders,
            water_plan,
            server_time: now_ms,
            revision: self.revision,
        }
    }

    pub fn timer_specs(&self) -> Vec<TimerSpec> {
        if self.settings.paused_all {
            return Vec::new();
        }

        ReminderKind::ALL
            .iter()
            .copied()
            .filter_map(|kind| {
                let config = self.config(kind);
                if !config.enabled {
                    return None;
                }

                let runtime = self.reminders.get(&kind)?;
                let due_at_ms = match runtime.phase {
                    ReminderPhase::Active { due_at_ms } | ReminderPhase::Snoozed { due_at_ms } => {
                        due_at_ms
                    }
                    ReminderPhase::Paused { .. } | ReminderPhase::Disabled => return None,
                };

                Some(TimerSpec {
                    kind,
                    generation: runtime.generation,
                    due_at_ms,
                })
            })
            .collect()
    }

    #[cfg(test)]
    fn timer_generation(&self, kind: ReminderKind) -> u64 {
        self.reminders
            .get(&kind)
            .map_or(0, |runtime| runtime.generation)
    }

    pub fn is_timer_current(&self, kind: ReminderKind, generation: u64) -> bool {
        if self.settings.paused_all || !self.config(kind).enabled {
            return false;
        }

        self.reminders.get(&kind).is_some_and(|runtime| {
            runtime.generation == generation
                && matches!(
                    runtime.phase,
                    ReminderPhase::Active { .. } | ReminderPhase::Snoozed { .. }
                )
        })
    }

    pub fn current_due_at(&self, kind: ReminderKind) -> Option<i64> {
        let runtime = self.reminders.get(&kind)?;
        match runtime.phase {
            ReminderPhase::Active { due_at_ms } | ReminderPhase::Snoozed { due_at_ms } => {
                Some(due_at_ms)
            }
            ReminderPhase::Paused { .. } | ReminderPhase::Disabled => None,
        }
    }

    /// Срабатывает только если дедлайн действительно наступил.
    /// Следующий дедлайн считается от `now`, поэтому после сна/гибернации
    /// не накапливается очередь пропущенных уведомлений.
    pub fn fire_if_due(&mut self, kind: ReminderKind, now_ms: i64) -> Option<FireOutcome> {
        if self.settings.paused_all {
            return None;
        }

        self.water_plan.ensure_current(&self.settings, now_ms);

        let interval = interval_ms(self.config(kind).interval_minutes);
        let activity_duration = kind.activity_duration_seconds();
        let water_portion =
            (kind == ReminderKind::Water).then(|| self.water_plan.next_portion_ml(&self.settings));
        if let Some(portion_ml) = water_portion {
            self.water_plan
                .ensure_portion_capacity(&self.settings, portion_ml);
        }
        let refill_due = kind == ReminderKind::Water && self.water_plan.refill_due;
        let next_due_at = if kind == ReminderKind::Water {
            self.water_plan.next_due(&self.settings, now_ms)
        } else {
            now_ms.saturating_add(interval)
        };
        let runtime = self.reminders.get_mut(&kind)?;

        let due_at_ms = match runtime.phase {
            ReminderPhase::Active { due_at_ms } | ReminderPhase::Snoozed { due_at_ms } => due_at_ms,
            ReminderPhase::Paused { .. } | ReminderPhase::Disabled => return None,
        };

        if due_at_ms > now_ms {
            return None;
        }

        runtime.phase = ReminderPhase::Active {
            due_at_ms: next_due_at,
        };
        runtime.last_fired_at = Some(now_ms);
        runtime.activity = Some(ActivitySession {
            ends_at_ms: now_ms.saturating_add(i64::from(activity_duration) * 1_000),
            duration_seconds: activity_duration,
            water_portion_ml: water_portion,
            water_refill_due: refill_due,
        });
        self.revision = self.revision.wrapping_add(1);

        Some(FireOutcome {
            fired_at: now_ms,
            next_due_at,
        })
    }

    pub fn pause_all(&mut self, now_ms: i64) {
        if self.settings.paused_all {
            return;
        }

        self.settings.paused_all = true;
        self.freeze_remaining(now_ms);
        self.revision = self.revision.wrapping_add(1);
    }

    pub fn resume_all(&mut self, now_ms: i64) {
        if !self.settings.paused_all {
            return;
        }

        self.settings.paused_all = false;
        self.thaw_remaining(now_ms);
        self.revision = self.revision.wrapping_add(1);
    }

    /// Ставит на паузу только одно напоминание, сохраняя остаток таймера.
    pub fn pause_reminder(&mut self, kind: ReminderKind, now_ms: i64) -> Result<(), String> {
        if !self.config(kind).enabled {
            return Err(self.disabled_error(kind));
        }

        let interval = interval_ms(self.config(kind).interval_minutes);
        let not_found = self.not_found_error();
        let runtime = self.reminders.get_mut(&kind).ok_or(not_found)?;

        let (remaining_ms, mode) = match runtime.phase {
            ReminderPhase::Active { due_at_ms } => {
                ((due_at_ms - now_ms).max(0), TimerMode::Regular)
            }
            ReminderPhase::Snoozed { due_at_ms } => {
                ((due_at_ms - now_ms).max(0), TimerMode::Snoozed)
            }
            ReminderPhase::Paused { .. } => return Ok(()),
            ReminderPhase::Disabled => {
                return Err(if self.is_en() {
                    "Reminder is disabled".into()
                } else {
                    "Напоминание выключено".into()
                });
            }
        };

        runtime.phase = ReminderPhase::Paused {
            remaining_ms: if remaining_ms > 0 {
                remaining_ms
            } else {
                interval
            },
            mode,
            reason: PauseReason::Individual,
        };
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    /// Продолжает только индивидуально приостановленный таймер.
    pub fn resume_reminder(&mut self, kind: ReminderKind, now_ms: i64) -> Result<(), String> {
        if self.settings.paused_all {
            return Err(if self.is_en() {
                "Turn off the global pause first".into()
            } else {
                "Сначала снимите глобальную паузу".into()
            });
        }
        if !self.config(kind).enabled {
            return Err(self.disabled_error(kind));
        }

        let not_found = self.not_found_error();
        let runtime = self.reminders.get_mut(&kind).ok_or(not_found)?;

        let ReminderPhase::Paused {
            remaining_ms,
            mode,
            reason,
        } = runtime.phase.clone()
        else {
            return Ok(());
        };

        if reason == PauseReason::Global {
            return Err(if self.is_en() {
                "This timer is stopped by the global pause".into()
            } else {
                "Этот таймер остановлен глобальной паузой".into()
            });
        }

        let due_at_ms = now_ms.saturating_add(remaining_ms.max(1));
        runtime.phase = match mode {
            TimerMode::Regular => ReminderPhase::Active { due_at_ms },
            TimerMode::Snoozed => ReminderPhase::Snoozed { due_at_ms },
        };
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    pub fn snooze(&mut self, kind: ReminderKind, minutes: u32, now_ms: i64) -> Result<(), String> {
        if !(MIN_SNOOZE_MINUTES..=MAX_SNOOZE_MINUTES).contains(&minutes) {
            return Err(if self.is_en() {
                format!("Snooze is available for {MIN_SNOOZE_MINUTES}–{MAX_SNOOZE_MINUTES} minutes")
            } else {
                format!("Отложить можно на {MIN_SNOOZE_MINUTES}–{MAX_SNOOZE_MINUTES} минут")
            });
        }
        if self.settings.paused_all {
            return Err(if self.is_en() {
                "Turn off the global pause first".into()
            } else {
                "Сначала снимите глобальную паузу".into()
            });
        }
        if !self.config(kind).enabled {
            return Err(self.disabled_error(kind));
        }

        let not_found = self.not_found_error();
        let runtime = self.reminders.get_mut(&kind).ok_or(not_found)?;

        if matches!(runtime.phase, ReminderPhase::Paused { .. }) {
            return Err(if self.is_en() {
                "Resume this timer first".into()
            } else {
                "Сначала продолжите этот таймер".into()
            });
        }

        runtime.phase = ReminderPhase::Snoozed {
            due_at_ms: now_ms.saturating_add(i64::from(minutes) * 60_000),
        };
        runtime.activity = None;
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    pub fn reset_timer(&mut self, kind: ReminderKind, now_ms: i64) -> Result<(), String> {
        if !self.config(kind).enabled {
            return Err(self.disabled_error(kind));
        }

        let interval = interval_ms(self.config(kind).interval_minutes);
        let due_at_ms = if kind == ReminderKind::Water && !self.settings.paused_all {
            self.water_plan.ensure_current(&self.settings, now_ms);
            self.water_plan.next_due(&self.settings, now_ms)
        } else {
            now_ms.saturating_add(interval)
        };
        let phase = if self.settings.paused_all {
            ReminderPhase::Paused {
                remaining_ms: interval,
                mode: TimerMode::Regular,
                reason: PauseReason::Global,
            }
        } else {
            ReminderPhase::Active { due_at_ms }
        };

        let not_found = self.not_found_error();
        let runtime = self.reminders.get_mut(&kind).ok_or(not_found)?;
        runtime.phase = phase;
        runtime.last_fired_at = None;
        runtime.activity = None;
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    pub fn toggle_reminder(
        &mut self,
        kind: ReminderKind,
        enabled: bool,
        now_ms: i64,
    ) -> Result<(), String> {
        if self.config(kind).enabled == enabled {
            return Ok(());
        }

        let interval = interval_ms(self.config(kind).interval_minutes);
        let due_at_ms = if kind == ReminderKind::Water && enabled && !self.settings.paused_all {
            self.water_plan.ensure_current(&self.settings, now_ms);
            self.water_plan.next_due(&self.settings, now_ms)
        } else {
            now_ms.saturating_add(interval)
        };
        let phase = if !enabled {
            ReminderPhase::Disabled
        } else if self.settings.paused_all {
            ReminderPhase::Paused {
                remaining_ms: interval,
                mode: TimerMode::Regular,
                reason: PauseReason::Global,
            }
        } else {
            ReminderPhase::Active { due_at_ms }
        };

        config_mut(&mut self.settings, kind).enabled = enabled;
        let not_found = self.not_found_error();
        let runtime = self.reminders.get_mut(&kind).ok_or(not_found)?;
        runtime.phase = phase;
        runtime.activity = None;
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    pub fn complete_activity(&mut self, kind: ReminderKind, now_ms: i64) -> Result<(), String> {
        if !self.reminders.contains_key(&kind) {
            return Err(self.not_found_error());
        }
        self.finish_activity(kind, now_ms);
        Ok(())
    }

    /// Завершает практики, у которых истекло время, даже если пользователь
    /// не нажал «Готово». Для воды порция при этом считается выпитой.
    pub fn finalize_expired_activities(&mut self, now_ms: i64) -> bool {
        let mut changed = false;

        for kind in ReminderKind::ALL {
            let expired = self
                .reminders
                .get(&kind)
                .and_then(|runtime| runtime.activity.as_ref())
                .is_some_and(|activity| now_ms >= activity.ends_at_ms);

            if expired {
                self.finish_activity(kind, now_ms);
                changed = true;
            }
        }

        changed
    }

    fn finish_activity(&mut self, kind: ReminderKind, now_ms: i64) {
        let Some(runtime) = self.reminders.get_mut(&kind) else {
            return;
        };
        let Some(activity) = runtime.activity.take() else {
            return;
        };

        if kind == ReminderKind::Water {
            if let Some(portion_ml) = activity.water_portion_ml {
                self.water_plan.ensure_current(&self.settings, now_ms);
                self.water_plan
                    .add_portion(portion_ml, &self.settings, now_ms);
                self.replan_water(now_ms);
            }
        }
        self.revision = self.revision.wrapping_add(1);
    }

    fn replan_water(&mut self, now_ms: i64) {
        if !self.config(ReminderKind::Water).enabled || self.settings.paused_all {
            return;
        }
        self.water_plan.ensure_current(&self.settings, now_ms);
        let due_at_ms = self.water_plan.next_due(&self.settings, now_ms);
        if let Some(runtime) = self.reminders.get_mut(&ReminderKind::Water) {
            if matches!(runtime.phase, ReminderPhase::Active { .. }) {
                runtime.phase = ReminderPhase::Active { due_at_ms };
                runtime.generation = runtime.generation.wrapping_add(1);
            }
        }
    }

    pub fn apply_settings(&mut self, new_settings: SettingsDto, now_ms: i64) -> Result<(), String> {
        new_settings.validate()?;

        let old_settings = self.settings.clone();
        let pause_transition = !old_settings.paused_all && new_settings.paused_all;
        let resume_transition = old_settings.paused_all && !new_settings.paused_all;
        let water_pacing_changed = old_settings.bottle_volume_ml != new_settings.bottle_volume_ml
            || old_settings.workday_start_mode != new_settings.workday_start_mode
            || old_settings.workday_start_minutes != new_settings.workday_start_minutes
            || old_settings.workday_end_minutes != new_settings.workday_end_minutes
            || old_settings.daily_water_limit_ml != new_settings.daily_water_limit_ml
            || old_settings.water != new_settings.water;

        for kind in ReminderKind::ALL {
            let old_config = config(&old_settings, kind);
            let new_config = config(&new_settings, kind);

            if old_config != new_config {
                let interval = interval_ms(new_config.interval_minutes);
                let phase = if !new_config.enabled {
                    ReminderPhase::Disabled
                } else if new_settings.paused_all {
                    ReminderPhase::Paused {
                        remaining_ms: interval,
                        mode: TimerMode::Regular,
                        reason: PauseReason::Global,
                    }
                } else {
                    ReminderPhase::Active {
                        due_at_ms: now_ms.saturating_add(interval),
                    }
                };

                if let Some(runtime) = self.reminders.get_mut(&kind) {
                    runtime.phase = phase;
                    runtime.activity = None;
                    runtime.generation = runtime.generation.wrapping_add(1);
                }
            }
        }

        self.settings = new_settings;

        if pause_transition {
            self.freeze_remaining(now_ms);
        }
        if resume_transition {
            self.thaw_remaining(now_ms);
        }

        self.water_plan.ensure_current(&self.settings, now_ms);
        if water_pacing_changed {
            self.replan_water(now_ms);
        }
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    fn freeze_remaining(&mut self, now_ms: i64) {
        for kind in ReminderKind::ALL {
            if !self.config(kind).enabled {
                continue;
            }

            let interval = interval_ms(self.config(kind).interval_minutes);
            let Some(runtime) = self.reminders.get_mut(&kind) else {
                continue;
            };

            let (remaining_ms, mode) = match runtime.phase {
                ReminderPhase::Active { due_at_ms } => {
                    ((due_at_ms - now_ms).max(0), TimerMode::Regular)
                }
                ReminderPhase::Snoozed { due_at_ms } => {
                    ((due_at_ms - now_ms).max(0), TimerMode::Snoozed)
                }
                ReminderPhase::Paused { .. } | ReminderPhase::Disabled => continue,
            };

            // Если дедлайн уже прошёл, а задача ещё не успела сработать,
            // сохранять нулевой остаток бессмысленно — после resume
            // запускаем полный интервал.
            let remaining_ms = if remaining_ms > 0 {
                remaining_ms
            } else {
                interval
            };

            runtime.phase = ReminderPhase::Paused {
                remaining_ms,
                mode,
                reason: PauseReason::Global,
            };
            runtime.generation = runtime.generation.wrapping_add(1);
        }
    }

    fn thaw_remaining(&mut self, now_ms: i64) {
        for kind in ReminderKind::ALL {
            if !self.config(kind).enabled {
                continue;
            }

            let interval = interval_ms(self.config(kind).interval_minutes);
            let Some(runtime) = self.reminders.get_mut(&kind) else {
                continue;
            };

            let ReminderPhase::Paused {
                remaining_ms,
                mode,
                reason,
            } = runtime.phase.clone()
            else {
                continue;
            };

            // Индивидуальная пауза не должна сниматься кнопкой «Продолжить»
            // для всех таймеров.
            if reason == PauseReason::Individual {
                continue;
            }

            let remaining_ms = if remaining_ms > 0 {
                remaining_ms
            } else {
                interval
            };
            let due_at_ms = now_ms.saturating_add(remaining_ms);

            runtime.phase = match mode {
                TimerMode::Regular => ReminderPhase::Active { due_at_ms },
                TimerMode::Snoozed => ReminderPhase::Snoozed { due_at_ms },
            };
            runtime.generation = runtime.generation.wrapping_add(1);
        }
    }

    fn reminder_dto(&self, kind: ReminderKind, now_ms: i64) -> ReminderStateDto {
        let config = self.config(kind);
        let runtime = self.reminders.get(&kind);

        let (status, pause_reason, next_due_at, snoozed_until, remaining_seconds) =
            match runtime.map(|item| &item.phase) {
                Some(ReminderPhase::Active { due_at_ms }) if config.enabled => (
                    ReminderStatusDto::Active,
                    None,
                    Some(*due_at_ms),
                    None,
                    Some(seconds_until(*due_at_ms, now_ms)),
                ),
                Some(ReminderPhase::Snoozed { due_at_ms }) if config.enabled => (
                    ReminderStatusDto::Snoozed,
                    None,
                    Some(*due_at_ms),
                    Some(*due_at_ms),
                    Some(seconds_until(*due_at_ms, now_ms)),
                ),
                Some(ReminderPhase::Paused {
                    remaining_ms,
                    reason,
                    ..
                }) if config.enabled => (
                    ReminderStatusDto::Paused,
                    Some(match reason {
                        PauseReason::Global => PauseReasonDto::Global,
                        PauseReason::Individual => PauseReasonDto::Individual,
                    }),
                    None,
                    None,
                    Some(ceil_seconds(*remaining_ms)),
                ),
                _ => (ReminderStatusDto::Disabled, None, None, None, None),
            };

        let activity = if config.enabled {
            runtime
                .and_then(|item| item.activity.as_ref())
                .and_then(|activity| {
                    let remaining_ms = activity.ends_at_ms.saturating_sub(now_ms);
                    (remaining_ms > 0).then(|| ReminderActivityDto {
                        duration_seconds: activity.duration_seconds,
                        remaining_seconds: ceil_seconds(remaining_ms),
                        ends_at_ms: activity.ends_at_ms,
                        instruction: activity_instruction(
                            kind,
                            &self.settings,
                            activity.water_portion_ml,
                            activity.water_refill_due,
                        ),
                    })
                })
        } else {
            None
        };

        ReminderStateDto {
            kind,
            label: kind.title(self.settings.language).to_string(),
            enabled: config.enabled,
            interval_minutes: config.interval_minutes,
            status,
            pause_reason,
            next_due_at,
            snoozed_until,
            remaining_seconds,
            last_fired_at: runtime.and_then(|item| item.last_fired_at),
            activity,
        }
    }

    pub fn tick_payload(&self, now_ms: i64) -> TimerTickDto {
        let mut remaining_seconds = RemainingSecondsDto {
            water: None,
            stretch: None,
            eyes: None,
        };
        let mut activity_remaining_seconds = RemainingSecondsDto {
            water: None,
            stretch: None,
            eyes: None,
        };

        for kind in ReminderKind::ALL {
            let dto = self.reminder_dto(kind, now_ms);
            let activity_seconds = dto.activity.as_ref().map(|item| item.remaining_seconds);

            match kind {
                ReminderKind::Water => {
                    remaining_seconds.water = dto.remaining_seconds;
                    activity_remaining_seconds.water = activity_seconds;
                }
                ReminderKind::Stretch => {
                    remaining_seconds.stretch = dto.remaining_seconds;
                    activity_remaining_seconds.stretch = activity_seconds;
                }
                ReminderKind::Eyes => {
                    remaining_seconds.eyes = dto.remaining_seconds;
                    activity_remaining_seconds.eyes = activity_seconds;
                }
            }
        }

        TimerTickDto {
            server_time: now_ms,
            remaining_seconds,
            activity_remaining_seconds,
        }
    }
}

pub fn reminder_message(kind: ReminderKind, settings: &SettingsDto) -> String {
    let en = settings.language.is_en();
    match kind {
        ReminderKind::Water => {
            let portion = water_portion_ml(settings.bottle_volume_ml);
            if en {
                format!("Time to drink water: {portion} ml")
            } else {
                format!("Пора выпить воды: {portion} мл")
            }
        }
        ReminderKind::Stretch => if en {
            "Stand up and stretch for 2 minutes"
        } else {
            "Встаньте и разомнитесь в течение 2 минут"
        }
        .to_string(),
        ReminderKind::Eyes => if en {
            "Look into the distance for 20 seconds"
        } else {
            "Посмотрите вдаль в течение 20 секунд"
        }
        .to_string(),
    }
}

pub fn activity_instruction(
    kind: ReminderKind,
    settings: &SettingsDto,
    water_portion_override: Option<u32>,
    refill_due: bool,
) -> String {
    let en = settings.language.is_en();
    match kind {
        ReminderKind::Water => {
            let bottle_volume_ml = settings.bottle_volume_ml.max(1);
            let portion =
                water_portion_override.unwrap_or_else(|| water_portion_ml(bottle_volume_ml));
            if portion == 0 {
                if en {
                    "Daily water goal is complete. Extra water is optional.".to_string()
                } else {
                    "Дневная норма воды выполнена. Дополнительная вода — по желанию.".to_string()
                }
            } else if refill_due {
                if en {
                    format!(
                        "Time to refill your bottle ({}). After that, drink {portion} ml — about {}.",
                        format_bottle_liters(bottle_volume_ml, settings.language),
                        water_sip_label(portion, settings.language)
                    )
                } else {
                    format!(
                        "Пора наполнить бутылку ({}). После этого выпейте {portion} мл — примерно {}.",
                        format_bottle_liters(bottle_volume_ml, settings.language),
                        water_sip_label(portion, settings.language)
                    )
                }
            } else if en {
                format!(
                    "Drink {portion} ml from your {} bottle — about {}. Take small sips.",
                    format_bottle_liters(bottle_volume_ml, settings.language),
                    water_sip_label(portion, settings.language)
                )
            } else {
                format!(
                    "Выпейте {portion} мл из бутылки {} — примерно {}. Пейте небольшими глотками.",
                    format_bottle_liters(bottle_volume_ml, settings.language),
                    water_sip_label(portion, settings.language)
                )
            }
        }
        ReminderKind::Stretch => {
            if en {
                "Stand up and move: neck, shoulders, back. Two minutes away from the screen."
                    .to_string()
            } else {
                "Встаньте и подвигайтесь: шея, плечи, спина. Две минуты без экрана.".to_string()
            }
        }
        ReminderKind::Eyes => {
            if en {
                "Look at an object about 6 meters away for 20 seconds.".to_string()
            } else {
                "Смотрите на объект примерно в 6 метрах от экрана в течение 20 секунд.".to_string()
            }
        }
    }
}

pub fn water_portion_ml(bottle_volume_ml: u32) -> u32 {
    let raw = bottle_volume_ml.saturating_mul(2) / 5;
    let rounded = ((raw + 12) / 25) * 25;
    rounded.clamp(MIN_WATER_PORTION_ML, MAX_WATER_PORTION_ML)
}

pub fn water_sip_count(portion_ml: u32) -> u32 {
    ((portion_ml + WATER_SIP_ML / 2) / WATER_SIP_ML).max(1)
}

fn water_sip_label(portion_ml: u32, language: Language) -> String {
    let count = water_sip_count(portion_ml);
    if language.is_en() {
        return format!("{count} {}", if count == 1 { "sip" } else { "sips" });
    }

    let word = if count % 10 == 1 && count % 100 != 11 {
        "глоток"
    } else if (2..=4).contains(&(count % 10)) && !(12..=14).contains(&(count % 100)) {
        "глотка"
    } else {
        "глотков"
    };
    format!("{count} {word}")
}

fn format_bottle_liters(milliliters: u32, language: Language) -> String {
    let whole = milliliters / 1_000;
    let remainder = milliliters % 1_000;

    if language.is_en() {
        if remainder == 0 {
            return format!("{whole} L");
        }
        return if remainder.is_multiple_of(100) {
            format!("{whole}.{:01} L", remainder / 100)
        } else {
            format!("{whole}.{:02} L", remainder / 10)
        };
    }

    if remainder == 0 {
        format!("{whole} л")
    } else if remainder.is_multiple_of(100) {
        format!("{whole},{:01} л", remainder / 100)
    } else {
        format!("{whole},{:02} л", remainder / 10)
    }
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis().min(i64::MAX as u128) as i64)
        .unwrap_or(0)
}

pub fn interval_ms(minutes: u32) -> i64 {
    let minutes = minutes.clamp(MIN_INTERVAL_MINUTES, MAX_INTERVAL_MINUTES);
    i64::from(minutes) * 60_000
}

fn seconds_until(due_at_ms: i64, now_ms: i64) -> u64 {
    ceil_seconds(due_at_ms.saturating_sub(now_ms))
}

fn ceil_seconds(milliseconds: i64) -> u64 {
    if milliseconds <= 0 {
        0
    } else {
        (milliseconds as u64).div_ceil(1_000)
    }
}

fn settings_config(settings: &SettingsDto, kind: ReminderKind) -> &ReminderConfig {
    config(settings, kind)
}

fn config(settings: &SettingsDto, kind: ReminderKind) -> &ReminderConfig {
    match kind {
        ReminderKind::Water => &settings.water,
        ReminderKind::Stretch => &settings.stretch,
        ReminderKind::Eyes => &settings.eyes,
    }
}

fn config_mut(settings: &mut SettingsDto, kind: ReminderKind) -> &mut ReminderConfig {
    match kind {
        ReminderKind::Water => &mut settings.water,
        ReminderKind::Stretch => &mut settings.stretch,
        ReminderKind::Eyes => &mut settings.eyes,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: i64 = 1_000_000;
    const MINUTE: i64 = 60_000;

    fn state() -> RuntimeState {
        RuntimeState::new(SettingsDto::default(), T0)
    }

    fn water_state(state: &RuntimeState, now: i64) -> ReminderStateDto {
        state
            .snapshot(now)
            .reminders
            .into_iter()
            .find(|item| item.kind == ReminderKind::Water)
            .unwrap()
    }

    #[test]
    fn initial_schedule_uses_health_based_defaults() {
        let state = state();
        let water_due = state.current_due_at(ReminderKind::Water).unwrap();
        assert!(water_due > T0);
        assert_eq!(
            state.current_due_at(ReminderKind::Stretch),
            Some(T0 + 45 * MINUTE)
        );
        assert_eq!(state.current_due_at(ReminderKind::Eyes), None);
        assert_eq!(state.timer_specs().len(), 2);
    }

    #[test]
    fn fired_reminder_is_not_duplicated_and_starts_activity_timer() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();

        let fired = state.fire_if_due(ReminderKind::Water, due).unwrap();
        assert_eq!(fired.fired_at, due);
        assert!(fired.next_due_at > due);

        let water = water_state(&state, due);
        let activity = water.activity.unwrap();
        assert_eq!(activity.duration_seconds, WATER_ACTIVITY_SECONDS);
        assert_eq!(
            activity.remaining_seconds,
            u64::from(WATER_ACTIVITY_SECONDS)
        );
        assert!(activity.instruction.contains("200 мл"));

        // Повторный вызов на том же дедлайне не должен сработать снова.
        assert!(state.fire_if_due(ReminderKind::Water, due).is_none());
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(fired.next_due_at)
        );
    }

    #[test]
    fn activity_finishes_automatically_and_counts_water() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();

        let auto_at = due + 61_000;
        assert!(state.finalize_expired_activities(auto_at));

        let water = water_state(&state, auto_at);
        assert!(water.activity.is_none());
        assert_eq!(state.snapshot(auto_at).water_plan.consumed_ml, 200);
        assert!(state.current_due_at(ReminderKind::Water).is_some());
        assert!(!state.finalize_expired_activities(auto_at));
    }

    #[test]
    fn wake_after_long_sleep_fires_once_and_does_not_catch_up() {
        let mut state = state();
        let wake_at = T0 + 10 * 60 * MINUTE;

        let fired = state.fire_if_due(ReminderKind::Stretch, wake_at).unwrap();
        assert_eq!(fired.next_due_at, wake_at + 45 * MINUTE);
        assert!(state.fire_if_due(ReminderKind::Stretch, wake_at).is_none());
    }

    #[test]
    fn pause_resume_preserves_remaining_time() {
        let mut state = state();
        let pause_at = T0 + 10 * MINUTE;
        let due_at = state.current_due_at(ReminderKind::Water).unwrap();
        let remaining_ms = due_at - pause_at;
        state.pause_all(pause_at);

        assert!(state.settings().paused_all);
        assert!(state.timer_specs().is_empty());

        let water = water_state(&state, pause_at);
        assert!(matches!(water.status, ReminderStatusDto::Paused));
        assert!(matches!(water.pause_reason, Some(PauseReasonDto::Global)));
        assert_eq!(
            water.remaining_seconds,
            Some((remaining_ms as u64).div_ceil(1_000))
        );

        let resume_at = pause_at + 3 * 60 * MINUTE;
        state.resume_all(resume_at);
        assert!(!state.settings().paused_all);
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(resume_at + remaining_ms)
        );
    }

    #[test]
    fn individual_pause_survives_global_resume_until_explicitly_resumed() {
        let mut state = state();
        let pause_at = T0 + 10 * MINUTE;
        let due_at = state.current_due_at(ReminderKind::Water).unwrap();
        let remaining_ms = due_at - pause_at;
        state.pause_reminder(ReminderKind::Water, pause_at).unwrap();

        let water = water_state(&state, pause_at);
        assert!(matches!(
            water.pause_reason,
            Some(PauseReasonDto::Individual)
        ));
        assert_eq!(
            water.remaining_seconds,
            Some((remaining_ms as u64).div_ceil(1_000))
        );

        state.pause_all(pause_at + MINUTE);
        state.resume_all(pause_at + 2 * MINUTE);

        let water = water_state(&state, pause_at + 2 * MINUTE);
        assert!(matches!(water.status, ReminderStatusDto::Paused));
        assert!(matches!(
            water.pause_reason,
            Some(PauseReasonDto::Individual)
        ));

        let resume_at = pause_at + 3 * MINUTE;
        state
            .resume_reminder(ReminderKind::Water, resume_at)
            .unwrap();
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(resume_at + remaining_ms)
        );
    }

    #[test]
    fn resume_reminder_is_rejected_during_global_pause() {
        let mut state = state();
        state.pause_all(T0);
        let error = state.resume_reminder(ReminderKind::Water, T0).unwrap_err();
        assert!(error.contains("глобальную"));
    }

    #[test]
    fn pause_after_deadline_falls_back_to_full_interval_on_resume() {
        let mut state = state();
        let pause_at = T0 + 70 * MINUTE;
        state.pause_all(pause_at);

        let stretch = state
            .snapshot(pause_at)
            .reminders
            .into_iter()
            .find(|item| item.kind == ReminderKind::Stretch)
            .unwrap();
        assert_eq!(stretch.remaining_seconds, Some(45 * 60));

        let resume_at = pause_at + MINUTE;
        state.resume_all(resume_at);
        assert_eq!(
            state.current_due_at(ReminderKind::Stretch),
            Some(resume_at + 45 * MINUTE)
        );
    }

    #[test]
    fn snooze_does_not_change_regular_interval() {
        let mut state = state();
        let snooze_at = T0 + 5 * MINUTE;
        state.snooze(ReminderKind::Water, 5, snooze_at).unwrap();

        let water = water_state(&state, snooze_at);
        assert!(matches!(water.status, ReminderStatusDto::Snoozed));
        assert_eq!(water.interval_minutes, 60);
        assert_eq!(water.snoozed_until, Some(snooze_at + 5 * MINUTE));

        let snooze_due = snooze_at + 5 * MINUTE;
        let fired = state
            .fire_if_due(ReminderKind::Water, snooze_due)
            .expect("snoozed reminder must fire");
        assert!(fired.next_due_at > snooze_due);
    }

    #[test]
    fn snooze_is_rejected_while_individually_paused() {
        let mut state = state();
        state
            .pause_reminder(ReminderKind::Water, T0 + MINUTE)
            .unwrap();
        let error = state
            .snooze(ReminderKind::Water, 5, T0 + MINUTE)
            .unwrap_err();
        assert!(error.contains("продолжите"));
    }

    #[test]
    fn changing_interval_invalidates_old_timer_generation() {
        let mut state = state();
        let old_generation = state.timer_generation(ReminderKind::Stretch);

        let mut settings = state.settings().clone();
        settings.stretch.interval_minutes = 15;
        state.apply_settings(settings, T0 + MINUTE).unwrap();

        assert!(!state.is_timer_current(ReminderKind::Stretch, old_generation));
        assert_eq!(
            state.current_due_at(ReminderKind::Stretch),
            Some(T0 + MINUTE + 15 * MINUTE)
        );
    }

    #[test]
    fn disabling_reminder_cancels_its_timer_and_activity() {
        let mut state = state();
        let old_generation = state.timer_generation(ReminderKind::Water);
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();

        state
            .toggle_reminder(ReminderKind::Water, false, due)
            .unwrap();

        assert!(!state.config(ReminderKind::Water).enabled);
        assert!(!state.is_timer_current(ReminderKind::Water, old_generation));
        assert!(state
            .timer_specs()
            .iter()
            .all(|spec| spec.kind != ReminderKind::Water));
        assert!(water_state(&state, due).activity.is_none());
    }

    #[test]
    fn global_pause_via_settings_update_is_equivalent_to_pause_all() {
        let mut state = state();
        let pause_at = T0 + 2 * MINUTE;
        let due_at = state.current_due_at(ReminderKind::Water).unwrap();
        let remaining_ms = due_at - pause_at;

        let mut settings = state.settings().clone();
        settings.paused_all = true;
        state.apply_settings(settings, pause_at).unwrap();

        assert!(state.settings().paused_all);
        assert!(state.timer_specs().is_empty());

        let mut settings = state.settings().clone();
        settings.paused_all = false;
        let resume_at = T0 + 10 * MINUTE;
        state.apply_settings(settings, resume_at).unwrap();
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(resume_at + remaining_ms)
        );
    }

    #[test]
    fn water_portion_depends_on_bottle_volume_and_stays_safe() {
        assert_eq!(water_portion_ml(350), 150);
        assert_eq!(water_portion_ml(500), 200);
        assert_eq!(water_portion_ml(750), 250);
        assert_eq!(water_portion_ml(1_000), 250);
        assert_eq!(water_sip_count(150), 6);
        assert_eq!(water_sip_count(200), 8);
        assert_eq!(water_sip_count(250), 10);

        let settings = SettingsDto {
            bottle_volume_ml: 1_000,
            ..SettingsDto::default()
        };
        let mut state = RuntimeState::new(settings, T0);
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();

        let activity = water_state(&state, due).activity.unwrap();
        assert!(activity.instruction.contains("250 мл"));
        assert!(activity.instruction.contains("10 глотков"));
    }

    #[test]
    fn complete_activity_clears_the_session() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();
        assert!(water_state(&state, due).activity.is_some());

        state.complete_activity(ReminderKind::Water, due).unwrap();
        assert!(water_state(&state, due).activity.is_none());
    }

    #[test]
    fn water_plan_consumes_a_portion_only_after_completion() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();

        let before = state.snapshot(due).water_plan;
        assert_eq!(before.consumed_ml, 0);
        assert_eq!(before.remaining_ml, 500);

        state.complete_activity(ReminderKind::Water, due).unwrap();

        let after = state.snapshot(due).water_plan;
        assert_eq!(after.consumed_ml, 200);
        assert_eq!(after.remaining_ml, 300);
        assert_eq!(after.portions_done, 1);
        assert!(after.estimated_finish_at > due);
    }

    #[test]
    fn water_plan_requests_refill_before_daily_limit_when_bottle_is_low() {
        let settings = SettingsDto {
            bottle_volume_ml: 500,
            daily_water_limit_ml: Some(2_000),
            ..SettingsDto::default()
        };
        let mut plan = WaterPlan::new(&settings, T0);
        plan.add_portion(200, &settings, T0);
        plan.add_portion(200, &settings, T0);
        plan.ensure_portion_capacity(&settings, 200);

        assert!(plan.refill_due);
        assert_eq!(plan.dto(&settings, T0).bottle_remaining_ml, 0);
    }

    #[test]
    fn water_plan_starts_anew_on_the_next_day() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();
        state.complete_activity(ReminderKind::Water, due).unwrap();

        let next_day = due + 24 * 60 * MINUTE;
        state.ensure_water_day(next_day);

        let plan = state.snapshot(next_day).water_plan;
        assert_eq!(plan.consumed_ml, 0);
        assert_eq!(plan.remaining_ml, 500);
    }

    #[test]
    fn english_reminder_text_is_localized() {
        let settings = SettingsDto {
            language: Language::En,
            ..SettingsDto::default()
        };
        let instruction = activity_instruction(ReminderKind::Water, &settings, Some(200), false);
        assert!(instruction.contains("Drink 200 ml"));
        assert!(instruction.contains("sips"));
        assert_eq!(ReminderKind::Water.title(Language::En), "Water");
        assert_eq!(ReminderKind::Stretch.title(Language::En), "Stretch");
        assert_eq!(ReminderKind::Eyes.title(Language::En), "Eyes");
    }

    #[test]
    fn eyes_activity_uses_twenty_second_rule() {
        let mut settings = SettingsDto::default();
        settings.eyes.enabled = true;
        let mut state = RuntimeState::new(settings, T0);
        let due = state.current_due_at(ReminderKind::Eyes).unwrap();
        state.fire_if_due(ReminderKind::Eyes, due).unwrap();

        let eyes = state
            .snapshot(due)
            .reminders
            .into_iter()
            .find(|item| item.kind == ReminderKind::Eyes)
            .unwrap();
        assert_eq!(
            eyes.activity.unwrap().duration_seconds,
            EYES_ACTIVITY_SECONDS
        );
    }
}
