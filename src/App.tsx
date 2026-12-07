import { useEffect, useRef, useState } from "react";

import { ChangelogDialog } from "./components/ChangelogDialog";
import { ReminderCard } from "./components/ReminderCard";
import { ScrollRegion } from "./components/ScrollRegion";
import { SettingsPanel } from "./components/SettingsPanel";
import { Tutorial } from "./components/Tutorial";
import { UpdateDialog } from "./components/UpdateDialog";
import {
  ClockIcon,
  CloseIcon,
  InfoIcon,
  PauseIcon,
  PlayIcon,
  SettingsIcon
} from "./components/Icons";
import { useAppState } from "./hooks/useAppState";
import { useUpdateChecker } from "./hooks/useUpdateChecker";
import { openExternalUrl } from "./api";
import { APP_VERSION } from "./version";
import type { AppState, ReminderState } from "./types";

export default function App() {
  const app = useAppState();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const tutorialInitialized = useRef(false);
  const updater = useUpdateChecker(Boolean(app.state));
  const colorTheme = app.state?.settings.colorTheme ?? "graphite";

  useEffect(() => {
    document.documentElement.dataset.theme = colorTheme;
  }, [colorTheme]);

  useEffect(() => {
    if (!app.state || tutorialInitialized.current) {
      return;
    }

    tutorialInitialized.current = true;
    if (app.state.settings.showTutorialOnStart) {
      setTutorialOpen(true);
    }
  }, [app.state]);

  if (app.loading && !app.state) {
    return (
      <main className="app-shell centered-state">
        <div className="loading-card">
          <span className="loading-mark">
            <ClockIcon size={22} />
          </span>
          <h1>RemindMe</h1>
          <p>Загружаем расписание</p>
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
          <h1>Не удалось загрузить</h1>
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
  const next = nextReminder(state);

  return (
    <main className="app-shell" aria-busy={app.busy}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <ClockIcon size={18} />
          </span>
          <h1>RemindMe</h1>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="pause-all"
            disabled={app.busy}
            onClick={() => void (paused ? app.resumeAll() : app.pauseAll())}
          >
            {paused ? <PlayIcon size={15} /> : <PauseIcon size={15} />}
            {paused ? "Продолжить" : "Пауза"}
          </button>
          <button
            type="button"
            className="icon-action"
            disabled={app.busy}
            onClick={() => {
              app.clearError();
              setSettingsOpen(true);
            }}
            aria-label="Открыть настройки"
            title="Настройки"
          >
            <SettingsIcon size={18} />
          </button>
        </div>
      </header>

      <p className={`status-line ${paused ? "is-paused" : ""}`}>
        {statusText(state, next, paused, app.remaining)}
      </p>

      {app.error && (
        <div className="error-banner" role="alert">
          <span>{app.error}</span>
          <button
            type="button"
            className="icon-action"
            onClick={app.clearError}
            aria-label="Скрыть сообщение об ошибке"
          >
            <CloseIcon size={15} />
          </button>
        </div>
      )}

      <ScrollRegion className="content-scroll">
        <section className="reminders" aria-label="Напоминания">
          {state.reminders.map((reminder) => (
            <ReminderCard
              key={reminder.kind}
              reminder={reminder}
              waterPlan={reminder.kind === "water" ? state.waterPlan : null}
              remainingSeconds={app.remaining[reminder.kind]}
              activityRemainingSeconds={app.activityRemaining[reminder.kind]}
              snoozeMinutes={state.settings.snoozeMinutes}
              busy={app.busy}
              paused={paused}
              onToggle={(enabled) => {
                void app.toggleReminder(reminder.kind, enabled);
              }}
              onPauseToggle={() => {
                void app.setReminderPaused(
                  reminder.kind,
                  reminder.status !== "paused"
                );
              }}
              onReset={() => {
                void app.resetTimer(reminder.kind);
              }}
              onSnooze={() => {
                void app.snooze(reminder.kind, state.settings.snoozeMinutes);
              }}
              onCompleteActivity={() => {
                void app.completeActivity(reminder.kind);
              }}
            />
          ))}
        </section>

        <footer className="footer">
          <span>Закрытие окна скрывает приложение в трей.</span>
          <div className="footer-actions">
            {updater.message && (
              <span className="update-message">{updater.message}</span>
            )}
            <button
              type="button"
              className="footer-link"
              disabled={updater.checking}
              onClick={updater.check}
            >
              {updater.checking ? "Проверяю…" : "Проверить обновления"}
            </button>
            <button
              type="button"
              className="version-button"
              onClick={() => setChangelogOpen(true)}
              aria-label={`Версия ${APP_VERSION} и история изменений`}
            >
              <InfoIcon size={13} />
              v{APP_VERSION}
            </button>
          </div>
        </footer>
      </ScrollRegion>

      <p className="sr-only" aria-live="polite">
        {app.fired?.message ?? ""}
      </p>

      {settingsOpen && (
        <SettingsPanel
          settings={state.settings}
          busy={app.busy}
          error={app.error}
          onClose={() => setSettingsOpen(false)}
          onOpenTutorial={() => setTutorialOpen(true)}
          onSave={app.saveSettings}
        />
      )}

      {tutorialOpen && (
        <Tutorial
          onClose={() => setTutorialOpen(false)}
          onDisable={() => {
            void app.saveSettings({
              ...state.settings,
              showTutorialOnStart: false
            });
          }}
        />
      )}

      {changelogOpen && (
        <ChangelogDialog
          onClose={() => setChangelogOpen(false)}
          onCheckUpdates={updater.check}
          checking={updater.checking}
        />
      )}

      {updater.update && !tutorialOpen && !changelogOpen && !settingsOpen && (
        <UpdateDialog
          update={updater.update}
          onClose={updater.dismissUpdate}
          onUpdate={() => {
            void openExternalUrl(updater.update!.downloadUrl);
          }}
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

function statusText(
  state: AppState,
  next: ReminderState | null,
  paused: boolean,
  remaining: Record<ReminderState["kind"], number | null>
): string {
  if (paused) {
    return "Общая пауза. Оставшееся время сохранено.";
  }

  if (next) {
    const seconds = remaining[next.kind] ?? next.remainingSeconds;
    const suffix = seconds === null ? "" : ` · ${formatRemaining(seconds)}`;
    return `Следующее: ${next.label}${suffix}`;
  }

  const anyEnabled = state.reminders.some((item) => item.enabled);
  if (!anyEnabled) {
    return "Все напоминания выключены.";
  }
  return "Все таймеры приостановлены.";
}

function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${pad(minutes)}:${pad(rest)}`;
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}
