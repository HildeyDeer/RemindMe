use std::collections::HashMap;
use std::sync::Arc;

use parking_lot::Mutex;
#[cfg(desktop)]
use tauri::Manager;
use tauri::{AppHandle, Emitter};
use tokio_util::sync::CancellationToken;

use crate::settings::{self, SettingsDto};
use crate::state::{now_ms, AppStateDto, ReminderFiredDto, ReminderKind, RuntimeState, WaterPlan};
#[cfg(desktop)]
use crate::tray;
use crate::{history::HistoryStore, notifications, sound, timer};

pub struct AppCore {
    app: AppHandle,
    /// Сериализует команды и запись настроек. Состояние и диск не расходятся
    /// при одновременных вызовах из UI и трея.
    write_lock: Mutex<()>,
    inner: Mutex<RuntimeState>,
    tasks: Mutex<HashMap<ReminderKind, CancellationToken>>,
    ticker: Mutex<Option<CancellationToken>>,
    shutdown: CancellationToken,
    history: Mutex<HistoryStore>,
    last_history_snapshot: Mutex<Option<AppStateDto>>,
}

impl AppCore {
    pub fn new(app: AppHandle, settings: SettingsDto, water_plan: Option<WaterPlan>) -> Self {
        let state = RuntimeState::with_water_plan(settings, water_plan, now_ms());
        let history = HistoryStore::load(&app);

        Self {
            app,
            write_lock: Mutex::new(()),
            inner: Mutex::new(state),
            tasks: Mutex::new(HashMap::with_capacity(ReminderKind::ALL.len())),
            ticker: Mutex::new(None),
            shutdown: CancellationToken::new(),
            history: Mutex::new(history),
            last_history_snapshot: Mutex::new(None),
        }
    }

    pub fn start(self: &Arc<Self>) {
        {
            let mut ticker = self.ticker.lock();
            if ticker.is_some() {
                return;
            }

            let token = CancellationToken::new();
            *ticker = Some(token.clone());
            tauri::async_runtime::spawn(timer::run_ticker(Arc::clone(self), token));
        }

        self.reschedule_timers();
    }

    pub fn shutdown(&self) {
        self.shutdown.cancel();

        if let Some(token) = self.ticker.lock().take() {
            token.cancel();
        }

        let mut tasks = self.tasks.lock();
        for token in tasks.values() {
            token.cancel();
        }
        tasks.clear();
    }

    pub fn snapshot(&self) -> AppStateDto {
        self.inner.lock().snapshot(now_ms())
    }

    fn track_history(&self, snapshot: &AppStateDto) {
        let mut last = self.last_history_snapshot.lock();
        if let Some(previous) = last.as_ref() {
            let mut history = self.history.lock();
            if history.track(previous, snapshot) {
                if let Err(error) = history.save(&self.app) {
                    eprintln!("Не удалось сохранить историю: {error}");
                }
            }
        }
        *last = Some(snapshot.clone());
    }

    pub fn stats(&self, days: u32) -> crate::history::StatsDto {
        let snapshot = self.snapshot();
        self.history
            .lock()
            .stats(days, snapshot.water_plan.target_ml)
    }

    pub fn export_history(&self) -> Result<String, String> {
        self.history.lock().to_json()
    }

    pub fn import_history(&self, json: &str) -> Result<(), String> {
        let store = HistoryStore::from_json(json)?;
        let mut last = self.last_history_snapshot.lock();
        let mut history = self.history.lock();
        *history = store;
        history
            .save(&self.app)
            .map_err(|error| format!("Could not save statistics: {error}"))?;
        *last = None;
        Ok(())
    }

    pub fn settings(&self) -> SettingsDto {
        self.inner.lock().settings().clone()
    }

    pub(crate) fn on_ticker(self: &Arc<Self>) {
        let now = now_ms();
        let (payload, snapshot, water_plan) = {
            let mut state = self.inner.lock();
            let changed = state.finalize_expired_activities(now);
            let payload = state.tick_payload(now);
            let snapshot = changed.then(|| state.snapshot(now));
            let water_plan = changed.then(|| state.water_plan().clone());
            (payload, snapshot, water_plan)
        };

        self.track_history(&self.snapshot());

        if let (Some(snapshot), Some(water_plan)) = (snapshot, water_plan) {
            if let Err(error) = settings::save_water_plan(&self.app, &water_plan) {
                eprintln!("Не удалось сохранить план воды: {error}");
            }
            if let Err(error) = self.app.emit("state-updated", &snapshot) {
                eprintln!("Не удалось отправить state-updated: {error}");
            }
            self.reschedule_timers();
        }

        // Android reports the window as not visible/minimized even when the
        // webview is in the foreground, which would freeze the countdown.
        // On mobile the ticker always emits; Android pauses the process itself
        // when the app goes to the background.
        #[cfg(desktop)]
        if !self.main_window_visible() {
            return;
        }
        if let Err(error) = self.app.emit("timer-tick", &payload) {
            eprintln!("Не удалось отправить timer-tick: {error}");
        }
        #[cfg(target_os = "android")]
        crate::android::sync(&self.app, &self.snapshot(), false, false);
    }

    #[cfg(desktop)]
    fn main_window_visible(&self) -> bool {
        let Some(window) = self.app.get_webview_window("main") else {
            return false;
        };
        window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false)
    }

    pub fn update_settings(
        self: &Arc<Self>,
        new_settings: SettingsDto,
    ) -> Result<AppStateDto, String> {
        self.commit(|state, now| state.apply_settings(new_settings, now))
    }

    pub fn pause_all(self: &Arc<Self>) -> Result<AppStateDto, String> {
        self.commit(|state, now| {
            state.pause_all(now);
            Ok(())
        })
    }

    pub fn resume_all(self: &Arc<Self>) -> Result<AppStateDto, String> {
        self.commit(|state, now| {
            state.resume_all(now);
            Ok(())
        })
    }

    pub fn set_reminder_paused(
        self: &Arc<Self>,
        kind: ReminderKind,
        paused: bool,
    ) -> Result<AppStateDto, String> {
        self.commit(|state, now| {
            if paused {
                state.pause_reminder(kind, now)
            } else {
                state.resume_reminder(kind, now)
            }
        })
    }

    pub fn complete_activity(self: &Arc<Self>, kind: ReminderKind) -> Result<AppStateDto, String> {
        self.commit(|state, now| state.complete_activity(kind, now))
    }

    pub fn snooze(
        self: &Arc<Self>,
        kind: ReminderKind,
        minutes: Option<u32>,
    ) -> Result<AppStateDto, String> {
        self.commit(|state, now| {
            let minutes = minutes.unwrap_or_else(|| state.settings().snooze_minutes);
            state.snooze(kind, minutes, now)
        })
    }

    pub fn reset_timer(self: &Arc<Self>, kind: ReminderKind) -> Result<AppStateDto, String> {
        self.commit(|state, now| state.reset_timer(kind, now))
    }

    pub fn toggle_reminder(
        self: &Arc<Self>,
        kind: ReminderKind,
        enabled: bool,
    ) -> Result<AppStateDto, String> {
        self.commit(|state, now| state.toggle_reminder(kind, enabled, now))
    }

    pub(crate) fn on_timer_due(&self, kind: ReminderKind, generation: u64) -> Option<i64> {
        let now = now_ms();
        let (snapshot, outcome, settings, message) = {
            let mut state = self.inner.lock();

            if !state.is_timer_current(kind, generation) {
                return None;
            }

            let due_at = state.current_due_at(kind)?;
            if now < due_at {
                return Some(due_at);
            }

            let outcome = state.fire_if_due(kind, now)?;
            let snapshot = state.snapshot(now);
            let settings = state.settings().clone();
            let message = state.reminder_message(kind);
            (snapshot, outcome, settings, message)
        };

        self.track_history(&snapshot);

        if let Err(error) = self.app.emit("state-updated", &snapshot) {
            eprintln!("Не удалось отправить state-updated: {error}");
        }
        #[cfg(target_os = "android")]
        crate::android::sync(&self.app, &snapshot, true, true);

        let payload = ReminderFiredDto {
            kind,
            fired_at: outcome.fired_at,
            message: message.clone(),
        };
        if let Err(error) = self.app.emit("reminder-fired", &payload) {
            eprintln!("Не удалось отправить reminder-fired: {error}");
        }

        let native_shown = if settings.show_native_notifications {
            notifications::send_native(
                &self.app,
                kind,
                &message,
                settings.sound_enabled,
                settings.language,
            )
        } else {
            false
        };

        // Если нативные уведомления выключены или не отправились,
        // отдельный системный сигнал всё равно можно включить настройкой.
        if settings.sound_enabled && !native_shown {
            sound::play();
        }

        if settings.show_window_on_reminder {
            notifications::show_main_window(&self.app);
        }

        Some(outcome.next_due_at)
    }

    fn commit<F>(self: &Arc<Self>, mutate: F) -> Result<AppStateDto, String>
    where
        F: FnOnce(&mut RuntimeState, i64) -> Result<(), String>,
    {
        let _write_guard = self.write_lock.lock();
        let now = now_ms();

        let (snapshot, water_plan) = {
            let mut state = self.inner.lock();
            mutate(&mut state, now)?;
            (state.snapshot(now), state.water_plan().clone())
        };

        self.track_history(&snapshot);

        let save_result = settings::save(&self.app, &snapshot.settings);
        let water_save_result = settings::save_water_plan(&self.app, &water_plan);

        self.reschedule_timers();
        #[cfg(desktop)]
        tray::update(&self.app, &snapshot);
        self.apply_window_preferences(&snapshot.settings);

        if let Err(error) = self.app.emit("state-updated", &snapshot) {
            eprintln!("Не удалось отправить state-updated: {error}");
        }
        #[cfg(target_os = "android")]
        crate::android::sync(&self.app, &snapshot, false, true);

        if let Err(error) = save_result {
            // Состояние уже применено в памяти, но пользователь должен знать,
            // что после перезапуска настройки могут не сохраниться.
            return Err(if snapshot.settings.language.is_en() {
                format!("The change was applied, but settings were not saved: {error}")
            } else {
                format!("Изменение применено, но настройки не сохранены: {error}")
            });
        }
        if let Err(error) = water_save_result {
            return Err(if snapshot.settings.language.is_en() {
                format!("The change was applied, but the water plan was not saved: {error}")
            } else {
                format!("Изменение применено, но план воды не сохранён: {error}")
            });
        }

        Ok(snapshot)
    }

    fn apply_window_preferences(&self, settings: &SettingsDto) {
        #[cfg(desktop)]
        if let Some(window) = self.app.get_webview_window("main") {
            if let Err(error) = window.set_title(settings.language.window_title()) {
                eprintln!("Не удалось изменить заголовок окна: {error}");
            }
            if let Err(error) = window.set_always_on_top(settings.always_on_top) {
                eprintln!("Не удалось изменить always-on-top: {error}");
            }
        }
        #[cfg(mobile)]
        let _ = settings;
    }

    pub(crate) fn reschedule_timers(self: &Arc<Self>) {
        let specs = self.inner.lock().timer_specs();
        let mut tasks = self.tasks.lock();

        for token in tasks.values() {
            token.cancel();
        }
        tasks.clear();

        if self.shutdown.is_cancelled() {
            return;
        }

        for spec in specs {
            let token = CancellationToken::new();
            tasks.insert(spec.kind, token.clone());
            tauri::async_runtime::spawn(timer::run_timer(Arc::clone(self), spec, token));
        }
    }
}
