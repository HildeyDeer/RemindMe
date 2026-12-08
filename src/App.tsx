import { useEffect, useRef, useState } from "react";
import {
  isPermissionGranted,
  requestPermission,
} from "@tauri-apps/plugin-notification";
import { addPluginListener } from "@tauri-apps/api/core";

import { ChangelogDialog } from "./components/ChangelogDialog";
import { ReminderCard } from "./components/ReminderCard";
import { ScrollRegion } from "./components/ScrollRegion";
import { SettingsPanel } from "./components/SettingsPanel";
import { StatsDialog } from "./components/StatsDialog";
import { Toast } from "./components/Toast";
import { Tutorial } from "./components/Tutorial";
import { UpdateDialog } from "./components/UpdateDialog";
import {
  ClockIcon,
  CloseIcon,
  InfoIcon,
  MinimizeIcon,
  PauseIcon,
  PlayIcon,
  SettingsIcon,
  StatsIcon,
} from "./components/Icons";
import { useAppState } from "./hooks/useAppState";
import { useUpdateChecker } from "./hooks/useUpdateChecker";
import { I18nProvider, useI18n } from "./i18n";
import { hideMainWindow, minimizeMainWindow, openExternalUrl } from "./api";
import { takeAndroidAction, type AndroidAction } from "./api";
import { IS_MOBILE } from "./platform";
import { APP_VERSION } from "./version";
import type { Language } from "./types";

type AppModel = ReturnType<typeof useAppState>;

export default function App() {
  const app = useAppState();
  const language = app.state?.settings.language ?? "ru";

  return (
    <I18nProvider language={language}>
      <AppView app={app} />
    </I18nProvider>
  );
}

function AppView({ app }: { app: AppModel }) {
  const { t, language } = useI18n();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const tutorialInitialized = useRef(false);
  const appRef = useRef(app);
  const updater = useUpdateChecker(Boolean(app.state), language);
  const colorTheme = app.state?.settings.colorTheme ?? "graphite";
  const androidReady = Boolean(app.state);
  appRef.current = app;

  function applyAndroidAction(action: AndroidAction) {
    const current = appRef.current;
    if (!current.state) {
      return;
    }
    if (action.action === "complete" && action.kind) {
      void current.completeActivity(action.kind);
    } else if (action.action === "snooze" && action.kind) {
      void current.snooze(action.kind, action.minutes);
    } else if (action.action === "toggle-pause") {
      void (current.state.settings.pausedAll
        ? current.resumeAll()
        : current.pauseAll());
    }
  }

  useEffect(() => {
    document.documentElement.dataset.theme = colorTheme;
  }, [colorTheme]);

  useEffect(() => {
    if (!IS_MOBILE) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const granted = await isPermissionGranted();
        if (!granted && !cancelled) {
          await requestPermission();
        }
      } catch {
        // Notification permission is best-effort; reminders still work in-app.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!IS_MOBILE) {
      return;
    }

    const listener = addPluginListener<AndroidAction>(
      "remindme-native",
      "reminder-action",
      (payload) => {
        applyAndroidAction(payload);
      }
    ).catch(() => null);

    return () => {
      void listener.then((registration) => registration?.unregister());
    };
  }, []);

  useEffect(() => {
    if (!IS_MOBILE || !androidReady) {
      return;
    }

    let cancelled = false;

    async function drainPendingAction() {
      try {
        const pending = await takeAndroidAction();
        if (pending && !cancelled) {
          applyAndroidAction(pending);
        }
      } catch {
        // The pending action file is optional.
      }
    }

    void drainPendingAction();
    const timer = window.setInterval(() => {
      void drainPendingAction();
    }, 1_500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [androidReady]);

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
          <p>{t("app.loading")}</p>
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
          <h1>{t("app.loadFailed")}</h1>
          <p>{app.error ?? t("app.backendUnavailable")}</p>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void app.refresh()}
          >
            {t("app.retry")}
          </button>
        </div>
      </main>
    );
  }

  const state = app.state;
  const paused = state.settings.pausedAll;
  const status = paused
    ? t("app.statusPaused")
    : state.reminders.some((item) => item.enabled)
      ? ""
      : t("app.statusAllDisabled");

  function changeLanguage(next: Language) {
    if (app.busy || next === state.settings.language) {
      return;
    }
    void app.saveSettings({ ...state.settings, language: next });
  }

  return (
    <main
      className={`app-shell ${IS_MOBILE ? "is-mobile" : ""}`}
      aria-busy={app.busy}
    >
      <header className="topbar">
        <div className="brand" data-tauri-drag-region>
          <span className="brand-mark" aria-hidden="true">
            <ClockIcon size={18} />
          </span>
          <h1>RemindMe</h1>
        </div>
        <div
          className="topbar-drag"
          data-tauri-drag-region
          aria-hidden="true"
        />
        <div className="top-actions">
          <button
            type="button"
            className="icon-action"
            onClick={() => setStatsOpen(true)}
            aria-label={t("app.stats")}
            title={t("app.stats")}
          >
            <StatsIcon size={18} />
          </button>
          <button
            type="button"
            className="pause-all"
            disabled={app.busy}
            aria-label={paused ? t("app.resume") : t("app.pause")}
            title={paused ? t("app.resume") : t("app.pause")}
            onClick={() => void (paused ? app.resumeAll() : app.pauseAll())}
          >
            {paused ? <PlayIcon size={15} /> : <PauseIcon size={15} />}
            <span className="pause-label">
              {paused ? t("app.resume") : t("app.pause")}
            </span>
          </button>
          <div
            className="language-switch"
            role="group"
            aria-label={t("app.languageAria")}
          >
            {(["ru", "en"] as const).map((code) => (
              <button
                key={code}
                type="button"
                className={state.settings.language === code ? "is-active" : ""}
                aria-pressed={state.settings.language === code}
                disabled={app.busy}
                onClick={() => changeLanguage(code)}
              >
                {code === "ru" ? t("app.languageRu") : t("app.languageEn")}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-action"
            disabled={app.busy}
            onClick={() => {
              app.clearError();
              setSettingsOpen(true);
            }}
            aria-label={t("app.openSettings")}
            title={t("app.settings")}
          >
            <SettingsIcon size={18} />
          </button>
          <span className="window-separator" aria-hidden="true" />
          {!IS_MOBILE && (
            <>
              <button
                type="button"
                className="window-action"
                onClick={() => void minimizeMainWindow()}
                aria-label={t("app.minimize")}
                title={t("app.minimize")}
              >
                <MinimizeIcon size={14} />
              </button>
              <button
                type="button"
                className="window-action window-action-close"
                onClick={() => void hideMainWindow()}
                aria-label={t("app.closeWindow")}
                title={t("app.closeWindow")}
              >
                <CloseIcon size={14} />
              </button>
            </>
          )}
        </div>
      </header>

      <div className="app-content">
        {status && (
          <p className={`status-line ${paused ? "is-paused" : ""}`}>{status}</p>
        )}

        {app.error && (
          <div className="error-banner" role="alert">
            <span>{app.error}</span>
            <button
              type="button"
              className="icon-action"
              onClick={app.clearError}
              aria-label={t("app.hideError")}
            >
              <CloseIcon size={15} />
            </button>
          </div>
        )}

        <ScrollRegion className="content-scroll">
          <section className="reminders" aria-label={t("app.remindersAria")}>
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
                    reminder.status !== "paused",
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
            <span>{t("app.footerHint")}</span>
            <div className="footer-actions">
              <button
                type="button"
                className="footer-link"
                disabled={updater.checking}
                onClick={updater.check}
              >
                {updater.checking
                  ? t("app.checkingUpdates")
                  : t("app.checkUpdates")}
              </button>
              <button
                type="button"
                className="version-button"
                onClick={() => setChangelogOpen(true)}
                aria-label={t("app.versionAria", { version: APP_VERSION })}
              >
                <InfoIcon size={13} />v{APP_VERSION}
              </button>
            </div>
          </footer>
        </ScrollRegion>
      </div>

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
              showTutorialOnStart: false,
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

      {statsOpen && <StatsDialog onClose={() => setStatsOpen(false)} />}

      {updater.update &&
        !tutorialOpen &&
        !changelogOpen &&
        !settingsOpen &&
        !statsOpen && (
        <UpdateDialog
          update={updater.update}
          onClose={updater.dismissUpdate}
          onUpdate={() => {
            void openExternalUrl(updater.update!.downloadUrl);
          }}
        />
      )}

      <Toast
        key={updater.message ?? "toast"}
        message={updater.message}
        tone={updater.messageTone}
        onClose={updater.clearMessage}
      />
    </main>
  );
}
