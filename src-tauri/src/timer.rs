use std::sync::Arc;
use std::time::Duration;

use tokio::time::{interval, sleep, MissedTickBehavior};
use tokio_util::sync::CancellationToken;

use crate::core::AppCore;
use crate::state::{now_ms, TimerSpec};

/// Даже если системные часы/монотонное время поведут себя нестандартно
/// после сна, планировщик не будет спать дольше 30 секунд без перепроверки.
const MAX_SLEEP_MS: i64 = 30_000;

pub async fn run_timer(core: Arc<AppCore>, spec: TimerSpec, cancel: CancellationToken) {
    let mut due_at_ms = spec.due_at_ms;

    loop {
        if cancel.is_cancelled() {
            return;
        }

        let now = now_ms();
        if now >= due_at_ms {
            match core.on_timer_due(spec.kind, spec.generation) {
                // Тот же tokio-task продолжает обслуживать следующее
                // срабатывание, пока настройки/пауза не отменят его.
                Some(next_due_at) => {
                    due_at_ms = next_due_at;
                    continue;
                }
                None => return,
            }
        }

        let wait_ms = (due_at_ms - now).clamp(1, MAX_SLEEP_MS) as u64;

        tokio::select! {
            () = cancel.cancelled() => return,
            () = sleep(Duration::from_millis(wait_ms)) => {}
        }
    }
}

pub async fn run_ticker(core: Arc<AppCore>, cancel: CancellationToken) {
    let mut ticker = interval(Duration::from_secs(1));
    ticker.set_missed_tick_behavior(MissedTickBehavior::Skip);

    loop {
        tokio::select! {
            () = cancel.cancelled() => return,
            _ = ticker.tick() => core.emit_tick_if_visible(),
        }
    }
}
