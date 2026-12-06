import { useState } from "react";

import { ReminderCard } from "./components/ReminderCard";
import { SettingsPanel } from "./components/SettingsPanel";
import { useAppState } from "./hooks/useAppState";
import type { AppState, ReminderState } from "./types";

export default function App() {
  const app = useAppState();
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (app.loading && !app.state) {
    return (
      <main className="app-shell centered-state">
        <div className="loading-card">
          <span className="loading-drop" aria-hidden="true">
            💧
          </span>
          <h1>RemindMe</h1>
          <p>Загружаем настройки и таймеры…</p>
          <div className="loading-bar" aria-hidden="true">
            <span />
          </div>
        </div>
      </main>
    );
  }

  if (!app.state) {
    return (
      <main className="app-shell centered-state">
        <div className="loading-card">
          <span className="loading-drop" aria-hidden="true">
            !
          </span>
          <h1>Не удалось запустить</h1>
          <p>{app.error ?? "Бэкенд приложения недоступен."}</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void app.refresh()}
          >
            Повторить
          </button>
        </div>
      </main>
    );
  }

  const state = app.state;
  const paused = state.settings.pausedAll;
  const enabledCount = state.reminders.filter((item) => item.enabled).length;
  const next = nextReminder(state);

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <div>
            <p className="eyebrow">Забота о себе</p>
            <h1>RemindMe</h1>
          </div>
        </div>

        <button
          type="button"
          className={`button ${paused ? "button-primary" : "button-ghost"}`}
          disabled={app.busy}
          onClick={() =>
            void (paused ? app.resumeAll() : app.pauseAll())
          }
        >
          {paused ? "Продолжить" : "Пауза всех"}
        </button>
      </header>

      <section className={`overview ${paused ? "is-paused" : ""}`}>
        <div className="overview-copy">
          <span className={`live-dot ${paused ? "paused" : ""}`} />
          <div>
            <strong>
              {paused ? "Все напоминания на паузе" : "Таймеры работают"}
            </strong>
            <p>
              {paused
                ? "Оставшееся время сохранено и продолжится с того же места."
                : next
                  ? nextText(next)
                  : "Включите хотя бы одно напоминание."}
            </p>
          </div>
        </div>
        <span className="enabled-count">
          {enabledCount} из {state.reminders.length}
        </span>
      </section>

      {app.error && (
        <div className="error-banner" role="alert">
          <span>{app.error}</span>
          <button
            type="button"
            className="icon-button"
            onClick={app.clearError}
            aria-label="Скрыть сообщение об ошибке"
          >
            ×
          </button>
        </div>
      )}

      <section className="cards" aria-label="Типы напоминаний">
        {state.reminders.map((reminder) => (
          <ReminderCard
            key={reminder.kind}
            reminder={reminder}
            remainingSeconds={app.remaining[reminder.kind]}
            snoozeMinutes={state.settings.snoozeMinutes}
            busy={app.busy}
            paused={paused}
            highlighted={app.fired?.kind === reminder.kind}
            onToggle={(enabled) => {
              void app.toggleReminder(reminder.kind, enabled);
            }}
            onReset={() => {
              void app.resetTimer(reminder.kind);
            }}
            onSnooze={() => {
              void app.snooze(
                reminder.kind,
                state.settings.snoozeMinutes
              );
            }}
          />
        ))}
      </section>

      <footer className="app-footer">
        <span>При закрытии окно скрывается в системный трей.</span>
        <button
          type="button"
          className="button button-ghost settings-trigger"
          onClick={() => {
            app.clearError();
            setSettingsOpen(true);
          }}
          disabled={app.busy}
        >
          ⚙ Настройки
        </button>
      </footer>

      {app.fired && (
        <aside className="toast" role="status">
          <div>
            <strong>{app.fired.message}</strong>
            <span>Сработало в {formatClock(app.fired.firedAt)}</span>
          </div>
          {!paused && (
            <button
              type="button"
              className="button button-soft button-compact"
              onClick={() => {
                void app.snooze(
                  app.fired!.kind,
                  state.settings.snoozeMinutes
                );
                app.clearFired();
              }}
            >
              Отложить
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={app.clearFired}
            aria-label="Скрыть уведомление"
          >
            ×
          </button>
        </aside>
      )}

      {settingsOpen && (
        <SettingsPanel
          settings={state.settings}
          busy={app.busy}
          error={app.error}
          onClose={() => setSettingsOpen(false)}
          onSave={app.saveSettings}
        />
      )}
    </main>
  );
}

function nextReminder(state: AppState): ReminderState | null {
  let result: ReminderState | null = null;

  for (const reminder of state.reminders) {
    if (!reminder.enabled || reminder.nextDueAt === null) {
      continue;
    }
    if (
      result === null ||
      reminder.nextDueAt < (result.nextDueAt ?? Number.MAX_SAFE_INTEGER)
    ) {
      result = reminder;
    }
  }

  return result;
}

function nextText(reminder: ReminderState): string {
  if (!reminder.nextDueAt) {
    return `Следующее: ${reminder.label}.`;
  }

  const prefix = reminder.status === "snoozed" ? "Отложено" : "Следующее";
  return `${prefix}: «${reminder.label}» в ${formatClock(reminder.nextDueAt)}.`;
}

function formatClock(timestamp: number): string {
  return new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}
