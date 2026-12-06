use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::settings::{
    ReminderConfig, SettingsDto, MAX_INTERVAL_MINUTES, MAX_SNOOZE_MINUTES, MIN_INTERVAL_MINUTES,
    MIN_SNOOZE_MINUTES,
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

    pub const fn title_ru(self) -> &'static str {
        match self {
            Self::Water => "Вода",
            Self::Stretch => "Разминка",
            Self::Eyes => "Глаза",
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
    pub instruction: String,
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
    revision: u64,
}

impl RuntimeState {
    pub fn new(settings: SettingsDto, now_ms: i64) -> Self {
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
                ReminderPhase::Active {
                    due_at_ms: now_ms.saturating_add(interval_ms(config.interval_minutes)),
                }
            };

            reminders.insert(kind, ReminderRuntime::new(phase));
        }

        Self {
            settings,
            reminders,
            revision: 1,
        }
    }

    pub fn settings(&self) -> &SettingsDto {
        &self.settings
    }

    pub fn config(&self, kind: ReminderKind) -> &ReminderConfig {
        settings_config(&self.settings, kind)
    }

    pub fn reminder_message(&self, kind: ReminderKind) -> String {
        reminder_message(kind, &self.settings)
    }

    pub fn snapshot(&self, now_ms: i64) -> AppStateDto {
        let reminders = ReminderKind::ALL
            .iter()
            .copied()
            .map(|kind| self.reminder_dto(kind, now_ms))
            .collect();

        AppStateDto {
            settings: self.settings.clone(),
            reminders,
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

        let interval = interval_ms(self.config(kind).interval_minutes);
        let activity_duration = kind.activity_duration_seconds();
        let activity_instruction = activity_instruction(kind, &self.settings);
        let runtime = self.reminders.get_mut(&kind)?;

        let due_at_ms = match runtime.phase {
            ReminderPhase::Active { due_at_ms } | ReminderPhase::Snoozed { due_at_ms } => due_at_ms,
            ReminderPhase::Paused { .. } | ReminderPhase::Disabled => return None,
        };

        if due_at_ms > now_ms {
            return None;
        }

        let next_due_at = now_ms.saturating_add(interval);
        runtime.phase = ReminderPhase::Active {
            due_at_ms: next_due_at,
        };
        runtime.last_fired_at = Some(now_ms);
        runtime.activity = Some(ActivitySession {
            ends_at_ms: now_ms.saturating_add(i64::from(activity_duration) * 1_000),
            duration_seconds: activity_duration,
            instruction: activity_instruction,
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
            return Err(format!("«{}» выключено в настройках", kind.title_ru()));
        }

        let interval = interval_ms(self.config(kind).interval_minutes);
        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;

        let (remaining_ms, mode) = match runtime.phase {
            ReminderPhase::Active { due_at_ms } => {
                ((due_at_ms - now_ms).max(0), TimerMode::Regular)
            }
            ReminderPhase::Snoozed { due_at_ms } => {
                ((due_at_ms - now_ms).max(0), TimerMode::Snoozed)
            }
            ReminderPhase::Paused { .. } => return Ok(()),
            ReminderPhase::Disabled => return Err("Напоминание выключено".into()),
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
            return Err("Сначала снимите глобальную паузу".into());
        }
        if !self.config(kind).enabled {
            return Err(format!("«{}» выключено в настройках", kind.title_ru()));
        }

        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;

        let ReminderPhase::Paused {
            remaining_ms,
            mode,
            reason,
        } = runtime.phase.clone()
        else {
            return Ok(());
        };

        if reason == PauseReason::Global {
            return Err("Этот таймер остановлен глобальной паузой".into());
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
            return Err(format!(
                "Отложить можно на {MIN_SNOOZE_MINUTES}–{MAX_SNOOZE_MINUTES} минут"
            ));
        }
        if self.settings.paused_all {
            return Err("Сначала снимите глобальную паузу".into());
        }
        if !self.config(kind).enabled {
            return Err(format!("«{}» выключено в настройках", kind.title_ru()));
        }

        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;

        if matches!(runtime.phase, ReminderPhase::Paused { .. }) {
            return Err("Сначала продолжите этот таймер".into());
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
            return Err(format!("«{}» выключено в настройках", kind.title_ru()));
        }

        let interval = interval_ms(self.config(kind).interval_minutes);
        let phase = if self.settings.paused_all {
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

        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;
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
        let phase = if !enabled {
            ReminderPhase::Disabled
        } else if self.settings.paused_all {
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

        config_mut(&mut self.settings, kind).enabled = enabled;
        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;
        runtime.phase = phase;
        runtime.activity = None;
        runtime.generation = runtime.generation.wrapping_add(1);
        self.revision = self.revision.wrapping_add(1);
        Ok(())
    }

    pub fn complete_activity(&mut self, kind: ReminderKind) -> Result<(), String> {
        let runtime = self
            .reminders
            .get_mut(&kind)
            .ok_or_else(|| "Напоминание не найдено".to_string())?;

        if runtime.activity.take().is_some() {
            self.revision = self.revision.wrapping_add(1);
        }
        Ok(())
    }

    pub fn apply_settings(&mut self, new_settings: SettingsDto, now_ms: i64) -> Result<(), String> {
        new_settings.validate()?;

        let old_settings = self.settings.clone();
        let pause_transition = !old_settings.paused_all && new_settings.paused_all;
        let resume_transition = old_settings.paused_all && !new_settings.paused_all;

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
                        instruction: activity.instruction.clone(),
                    })
                })
        } else {
            None
        };

        ReminderStateDto {
            kind,
            label: kind.title_ru().to_string(),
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
    match kind {
        ReminderKind::Water => format!(
            "Пора выпить воды: {} мл",
            water_portion_ml(settings.bottle_volume_ml)
        ),
        ReminderKind::Stretch => "Встаньте и разомнитесь в течение 2 минут".to_string(),
        ReminderKind::Eyes => "Посмотрите вдаль в течение 20 секунд".to_string(),
    }
}

pub fn activity_instruction(kind: ReminderKind, settings: &SettingsDto) -> String {
    match kind {
        ReminderKind::Water => {
            let bottle_volume_ml = settings.bottle_volume_ml.max(1);
            let portion = water_portion_ml(bottle_volume_ml);
            format!(
                "Выпейте {} мл из бутылки {} — примерно {}. Пейте небольшими глотками.",
                portion,
                format_bottle_liters(bottle_volume_ml),
                water_sip_label(portion)
            )
        }
        ReminderKind::Stretch => {
            "Встаньте и подвигайтесь: шея, плечи, спина. Две минуты без экрана.".to_string()
        }
        ReminderKind::Eyes => {
            "Смотрите на объект примерно в 6 метрах от экрана в течение 20 секунд.".to_string()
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

fn water_sip_label(portion_ml: u32) -> String {
    let count = water_sip_count(portion_ml);
    let word = if count % 10 == 1 && count % 100 != 11 {
        "глоток"
    } else if (2..=4).contains(&(count % 10)) && !(12..=14).contains(&(count % 100)) {
        "глотка"
    } else {
        "глотков"
    };
    format!("{count} {word}")
}

fn format_bottle_liters(milliliters: u32) -> String {
    let whole = milliliters / 1_000;
    let remainder = milliliters % 1_000;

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
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(T0 + 60 * MINUTE)
        );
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
        assert_eq!(fired.next_due_at, due + 60 * MINUTE);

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
            Some(due + 60 * MINUTE)
        );
    }

    #[test]
    fn activity_expires_without_touching_the_next_reminder() {
        let mut state = state();
        let due = state.current_due_at(ReminderKind::Water).unwrap();
        state.fire_if_due(ReminderKind::Water, due).unwrap();

        let water = water_state(&state, due + 61_000);
        assert!(water.activity.is_none());
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(due + 60 * MINUTE)
        );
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
        state.pause_all(pause_at);

        assert!(state.settings().paused_all);
        assert!(state.timer_specs().is_empty());

        let water = water_state(&state, pause_at);
        assert!(matches!(water.status, ReminderStatusDto::Paused));
        assert!(matches!(water.pause_reason, Some(PauseReasonDto::Global)));
        assert_eq!(water.remaining_seconds, Some(50 * 60));

        let resume_at = pause_at + 3 * 60 * MINUTE;
        state.resume_all(resume_at);
        assert!(!state.settings().paused_all);
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(resume_at + 50 * MINUTE)
        );
    }

    #[test]
    fn individual_pause_survives_global_resume_until_explicitly_resumed() {
        let mut state = state();
        let pause_at = T0 + 10 * MINUTE;
        state.pause_reminder(ReminderKind::Water, pause_at).unwrap();

        let water = water_state(&state, pause_at);
        assert!(matches!(
            water.pause_reason,
            Some(PauseReasonDto::Individual)
        ));
        assert_eq!(water.remaining_seconds, Some(50 * 60));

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
            Some(resume_at + 50 * MINUTE)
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

        let water = water_state(&state, pause_at);
        assert_eq!(water.remaining_seconds, Some(60 * 60));

        let resume_at = pause_at + MINUTE;
        state.resume_all(resume_at);
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(resume_at + 60 * MINUTE)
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
        assert_eq!(fired.next_due_at, snooze_due + 60 * MINUTE);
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
        let old_generation = state.timer_generation(ReminderKind::Water);

        let mut settings = state.settings().clone();
        settings.water.interval_minutes = 15;
        state.apply_settings(settings, T0 + MINUTE).unwrap();

        assert!(!state.is_timer_current(ReminderKind::Water, old_generation));
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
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
        let mut settings = state.settings().clone();
        settings.paused_all = true;
        state.apply_settings(settings, T0 + 2 * MINUTE).unwrap();

        assert!(state.settings().paused_all);
        assert!(state.timer_specs().is_empty());

        let mut settings = state.settings().clone();
        settings.paused_all = false;
        state.apply_settings(settings, T0 + 10 * MINUTE).unwrap();
        assert_eq!(
            state.current_due_at(ReminderKind::Water),
            Some(T0 + 10 * MINUTE + 58 * MINUTE)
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

        state.complete_activity(ReminderKind::Water).unwrap();
        assert!(water_state(&state, due).activity.is_none());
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
