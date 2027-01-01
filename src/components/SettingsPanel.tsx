import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  sipWord,
  useI18n,
  type TranslationKey
} from "../i18n";
import {
  isPermissionGranted,
  requestPermission
} from "@tauri-apps/plugin-notification";
import {
  getAndroidPermissions,
  openAndroidSettings
} from "../api";
import type {
  AndroidPermissions,
  ColorTheme,
  ReminderKind,
  Settings
} from "../types";
import { REMINDER_KINDS } from "../types";
import { IS_MOBILE } from "../platform";
import {
  BottleIcon,
  CloseIcon,
  EyeIcon,
  StretchIcon,
  VolumeIcon,
  WaterIcon
} from "./Icons";
import { ScrollRegion } from "./ScrollRegion";
import { SelectMenu } from "./SelectMenu";
import { TimePicker } from "./TimePicker";

interface SettingsPanelProps {
  settings: Settings;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onOpenTutorial: () => void;
  onSave: (settings: Settings) => Promise<boolean>;
}

type ErrorField =
  | ReminderKind
  | "snoozeMinutes"
  | "bottleVolumeMl"
  | "workday";
type FormErrors = Record<ErrorField, string | null>;

const EMPTY_ERRORS: FormErrors = {
  water: null,
  stretch: null,
  eyes: null,
  snoozeMinutes: null,
  bottleVolumeMl: null,
  workday: null
};

const MIN_INTERVAL = 1;
const MAX_INTERVAL = 1_440;
const MIN_SNOOZE = 1;
const MAX_SNOOZE = 1_440;
const MIN_BOTTLE = 250;
const MAX_BOTTLE = 2_000;

const REMINDER_NAMES: Record<ReminderKind, TranslationKey> = {
  water: "reminder.water",
  stretch: "reminder.stretch",
  eyes: "reminder.eyes"
};

const REMINDER_HINTS: Record<ReminderKind, TranslationKey> = {
  water: "settings.waterHint",
  stretch: "settings.stretchHint",
  eyes: "settings.eyesHint"
};

const THEMES: ColorTheme[] = ["graphite", "forest", "plum"];

const THEME_KEYS: Record<ColorTheme, TranslationKey> = {
  graphite: "theme.graphite",
  forest: "theme.forest",
  plum: "theme.plum"
};

export function SettingsPanel({
  settings,
  busy,
  error,
  onClose,
  onOpenTutorial,
  onSave
}: SettingsPanelProps) {
  const { t, language } = useI18n();
  const [draft, setDraft] = useState<Settings>(() => cloneSettings(settings));
  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [permissions, setPermissions] = useState<AndroidPermissions | null>(null);
  const [bottleInput, setBottleInput] = useState(() => String(settings.bottleVolumeMl));
  const [dailyLimitInput, setDailyLimitInput] = useState(() =>
    settings.dailyWaterLimitMl === null ? "" : String(settings.dailyWaterLimitMl)
  );
  const closedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!IS_MOBILE) {
      return;
    }
    void refreshPermissions();
  }, []);

  async function refreshPermissions() {
    try {
      setPermissions(await getAndroidPermissions());
    } catch {
      setPermissions(null);
    }
  }

  async function allowNotifications() {
    if (permissions?.notificationsEnabled) {
      void openAndroidSettings("notifications");
      return;
    }
    try {
      if (!(await isPermissionGranted())) {
        await requestPermission();
      }
      await refreshPermissions();
    } catch {
      // The system permission dialog may be unavailable.
    }
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        beginClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, saving]);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
      }
    },
    []
  );

  useEffect(() => {
    document.documentElement.dataset.theme = draft.colorTheme;
    return () => {
      document.documentElement.dataset.theme = settings.colorTheme;
    };
  }, [draft.colorTheme, settings.colorTheme]);

  const disabled = busy || saving || closing;
  const portion = waterPortionMl(draft.bottleVolumeMl);
  const sips = waterSipCount(portion);
  const sipsLabel = sipWord(language, sips, t);
  const millilitres = language === "ru" ? "мл" : "ml";

  function beginClose(force = false, after?: () => void) {
    if (closedRef.current || (!force && (busy || saving))) {
      return;
    }

    closedRef.current = true;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      if (after) {
        after();
      } else {
        onClose();
      }
    }, 180);
  }

  function clearError(field: ErrorField) {
    setErrors((current) => ({ ...current, [field]: null }));
  }

  function setReminderEnabled(kind: ReminderKind, enabled: boolean) {
    setDraft((current) =>
      replaceReminder(current, kind, {
        ...current[kind],
        enabled
      })
    );
  }

  function setReminderInterval(kind: ReminderKind, intervalMinutes: number) {
    clearError(kind);
    setDraft((current) =>
      replaceReminder(current, kind, {
        ...current[kind],
        intervalMinutes
      })
    );
  }

  function setSnoozeMinutes(snoozeMinutes: number) {
    clearError("snoozeMinutes");
    setDraft((current) => ({ ...current, snoozeMinutes }));
  }

  function changeBottleVolume(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 4);
    setBottleInput(digits);
    clearError("bottleVolumeMl");
    setDraft((current) => ({
      ...current,
      bottleVolumeMl: digits === "" ? 0 : Number(digits)
    }));
  }

  function setWorkdayStartMode(mode: Settings["workdayStartMode"]) {
    clearError("workday");
    setDraft((current) => ({ ...current, workdayStartMode: mode }));
  }

  function setWorkdayTime(
    key: "workdayStartMinutes" | "workdayEndMinutes",
    minutes: number
  ) {
    clearError("workday");
    setDraft((current) => ({ ...current, [key]: minutes }));
  }

  function changeDailyLimit(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 5);
    setDailyLimitInput(digits);
    clearError("workday");
    const parsed = digits === "" ? null : Number(digits);
    setDraft((current) => ({
      ...current,
      dailyWaterLimitMl: parsed === null || parsed === 0 ? null : parsed
    }));
  }

  function setBoolean(
    key:
      | "alwaysOnTop"
      | "showNativeNotifications"
      | "showWindowOnReminder"
      | "soundEnabled"
      | "showTutorialOnStart"
      | "startMinimized",
    value: boolean
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function setColorTheme(colorTheme: ColorTheme) {
    setDraft((current) => ({ ...current, colorTheme }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) {
      return;
    }

    const nextErrors = validate(draft, t);
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      return;
    }

    setSaving(true);
    let saved = false;
    try {
      // pausedAll мог измениться из трея, пока панель была открыта.
      saved = await onSave({
        ...draft,
        pausedAll: settings.pausedAll
      });
    } finally {
      setSaving(false);
    }

    if (saved) {
      beginClose(true);
    }
  }

  return (
    <div
      className={`modal-backdrop ${closing ? "is-closing" : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          beginClose();
        }
      }}
    >
      <section
        className={`settings-panel ${closing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings-header">
          <h2 id="settings-title">{t("settings.title")}</h2>
          <button
            type="button"
            className="icon-action"
            onClick={() => beginClose()}
            disabled={busy || saving}
            aria-label={t("settings.close")}
          >
            <CloseIcon size={18} />
          </button>
        </header>

        <ScrollRegion className="settings-form">
          <form
            id="settings-preferences"
            className="settings-form-inner"
            onSubmit={submit}
            noValidate
          >
            <div className="theme-picker">
              <span className="theme-picker-label">{t("settings.theme")}</span>
              <div
                className="theme-options"
                role="radiogroup"
                aria-label={t("settings.themeAria")}
              >
                {THEMES.map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    className="theme-option"
                    data-swatch={theme}
                    aria-pressed={draft.colorTheme === theme}
                    disabled={disabled}
                    onClick={() => setColorTheme(theme)}
                  >
                    <span className="theme-swatch" aria-hidden="true" />
                    <span>{t(THEME_KEYS[theme])}</span>
                  </button>
                ))}
              </div>
            </div>

            <section className="settings-section">
            <h3>{t("settings.reminders")}</h3>
            <p className="section-hint">{t("settings.remindersHint")}</p>

            {REMINDER_KINDS.map((kind) => (
              <div className="setting-reminder" key={kind}>
                <div className="setting-reminder-head">
                  <span className="settings-kind-icon">{kindIcon(kind)}</span>
                  <label className="setting-switch-label">
                    <span>{t(REMINDER_NAMES[kind])}</span>
                    <small>{t(REMINDER_HINTS[kind])}</small>
                  </label>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={draft[kind].enabled}
                      disabled={disabled}
                      onChange={(event) =>
                        setReminderEnabled(kind, event.currentTarget.checked)
                      }
                      aria-label={t("settings.enableAria", {
                        label: t(REMINDER_NAMES[kind])
                      })}
                    />
                    <span className="switch-track" aria-hidden="true">
                      <span className="switch-thumb" />
                    </span>
                  </label>
                </div>

                {kind !== "water" && (
                  <div className="interval-row">
                    <label htmlFor={`interval-${kind}`}>
                      {t("settings.interval")}
                    </label>
                    <div className="number-field">
                      <input
                        id={`interval-${kind}`}
                        type="number"
                        min={MIN_INTERVAL}
                        max={MAX_INTERVAL}
                        step={1}
                        value={draft[kind].intervalMinutes}
                        disabled={disabled || !draft[kind].enabled}
                        onChange={(event) =>
                          setReminderInterval(
                            kind,
                            Number(event.currentTarget.value)
                          )
                        }
                        aria-invalid={errors[kind] !== null}
                      />
                      <span>{t("common.minShort")}</span>
                    </div>
                  </div>
                )}

                {kind === "water" && (
                  <div className="bottle-settings">
                    <div className="bottle-settings-head">
                      <label id="bottle-volume-label">
                        <BottleIcon size={15} />
                        {t("settings.bottle")}
                      </label>
                      <div className="number-field volume-field">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={4}
                          value={bottleInput}
                          disabled={disabled}
                          aria-label={t("settings.bottleAria")}
                          aria-invalid={errors.bottleVolumeMl !== null}
                          onChange={(event) =>
                            changeBottleVolume(event.currentTarget.value)
                          }
                        />
                        <span>{millilitres}</span>
                      </div>
                    </div>
                    <p className="bottle-hint">
                      {t("settings.portion", {
                        ml: portion,
                        count: sips,
                        word: sipsLabel
                      })}
                    </p>

                    <div className="workday-row">
                      <label>{t("settings.start")}</label>
                      <div className="workday-controls">
                        <SelectMenu
                          ariaLabel={t("settings.start")}
                          className="workday-mode"
                          value={draft.workdayStartMode}
                          options={[
                            {
                              value: "fixed",
                              label: t("settings.startFixed")
                            },
                            {
                              value: "appStart",
                              label: t("settings.startApp")
                            }
                          ]}
                          disabled={disabled}
                          onChange={setWorkdayStartMode}
                        />
                        <TimePicker
                          value={draft.workdayStartMinutes}
                          disabled={
                            disabled || draft.workdayStartMode === "appStart"
                          }
                          onChange={(minutes) =>
                            setWorkdayTime("workdayStartMinutes", minutes)
                          }
                          ariaLabel={t("settings.startAria")}
                        />
                      </div>
                    </div>

                    <div className="workday-row">
                      <label>{t("settings.end")}</label>
                      <TimePicker
                        value={draft.workdayEndMinutes}
                        disabled={disabled}
                        onChange={(minutes) =>
                          setWorkdayTime("workdayEndMinutes", minutes)
                        }
                        ariaLabel={t("settings.endAria")}
                      />
                    </div>

                    <div className="workday-row">
                      <label>{t("settings.dailyLimit")}</label>
                      <div className="number-field volume-field">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={5}
                          value={dailyLimitInput}
                          placeholder={t("settings.noLimit")}
                          disabled={disabled}
                          aria-label={t("settings.limitAria")}
                          aria-invalid={errors.workday !== null}
                          onChange={(event) =>
                            changeDailyLimit(event.currentTarget.value)
                          }
                        />
                        <span>{millilitres}</span>
                      </div>
                    </div>

                    <p className="bottle-explanation">
                      {draft.dailyWaterLimitMl === null
                        ? t("settings.noLimitExplanation")
                        : t("settings.limitExplanation")}
                    </p>
                  </div>
                )}

                {errors[kind] && (
                  <p className="field-error" role="alert">
                    {errors[kind]}
                  </p>
                )}
                {kind === "water" && errors.bottleVolumeMl && (
                  <p className="field-error" role="alert">
                    {errors.bottleVolumeMl}
                  </p>
                )}
                {kind === "water" && errors.workday && (
                  <p className="field-error" role="alert">
                    {errors.workday}
                  </p>
                )}
              </div>
            ))}
          </section>

          {IS_MOBILE && (
            <section className="settings-section">
              <h3>{t("settings.mobilePermissions")}</h3>

              <div className="setting-row permission-row">
                <span>
                  <strong>{t("settings.notificationsPermission")}</strong>
                  <small>
                    {permissions?.notificationsEnabled
                      ? t("settings.notificationsAllowed")
                      : t("settings.notificationsBlocked")}
                  </small>
                </span>
                <div className="permission-status">
                  <span
                    className={`permission-pill ${
                      permissions?.notificationsEnabled ? "is-ok" : "is-warn"
                    }`}
                  >
                    {permissions?.notificationsEnabled
                      ? t("settings.notificationsAllowed")
                      : t("settings.notificationsBlocked")}
                  </span>
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    onClick={() => void allowNotifications()}
                  >
                    {permissions?.notificationsEnabled
                      ? t("settings.openSettings")
                      : t("settings.allowNotifications")}
                  </button>
                </div>
              </div>

              <div className="setting-row permission-row">
                <span>
                  <strong>{t("settings.batteryPermission")}</strong>
                  <small>
                    {permissions?.batteryOptimized
                      ? t("settings.batteryOptimized")
                      : t("settings.batteryOk")}
                  </small>
                </span>
                <div className="permission-status">
                  <span
                    className={`permission-pill ${
                      permissions?.batteryOptimized ? "is-warn" : "is-ok"
                    }`}
                  >
                    {permissions?.batteryOptimized
                      ? t("settings.batteryOptimized")
                      : t("settings.batteryOk")}
                  </span>
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    onClick={() => void openAndroidSettings("battery")}
                  >
                    {t("settings.openSettings")}
                  </button>
                </div>
              </div>

              <div className="setting-row permission-row">
                <span>
                  <strong>{t("settings.exactAlarms")}</strong>
                  <small>
                    {permissions?.exactAlarms
                      ? t("settings.exactAllowed")
                      : t("settings.exactBlocked")}
                  </small>
                </span>
                <div className="permission-status">
                  <span
                    className={`permission-pill ${
                      permissions?.exactAlarms ? "is-ok" : "is-warn"
                    }`}
                  >
                    {permissions?.exactAlarms
                      ? t("settings.exactAllowed")
                      : t("settings.exactBlocked")}
                  </span>
                  <button
                    type="button"
                    className="button button-ghost button-small"
                    onClick={() => void openAndroidSettings("exact-alarms")}
                  >
                    {t("settings.openSettings")}
                  </button>
                </div>
              </div>
            </section>
          )}

          <section className="settings-section">
            <h3>{t("settings.behavior")}</h3>

            {!IS_MOBILE && (
              <label className="setting-row">
                <span>
                  <strong>{t("settings.alwaysOnTop")}</strong>
                  <small>{t("settings.alwaysOnTopHint")}</small>
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={draft.alwaysOnTop}
                    disabled={disabled}
                    onChange={(event) =>
                      setBoolean("alwaysOnTop", event.currentTarget.checked)
                    }
                  />
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                </span>
              </label>
            )}

            {!IS_MOBILE && (
              <label className="setting-row">
                <span>
                  <strong>{t("settings.nativeNotifications")}</strong>
                  <small>{t("settings.nativeNotificationsHint")}</small>
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={draft.showNativeNotifications}
                    disabled={disabled}
                    onChange={(event) =>
                      setBoolean(
                        "showNativeNotifications",
                        event.currentTarget.checked
                      )
                    }
                  />
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                </span>
              </label>
            )}

            <label className="setting-row">
              <span>
                <strong>
                  <VolumeIcon size={15} /> {t("settings.sound")}
                </strong>
                <small>{t("settings.soundHint")}</small>
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={draft.soundEnabled}
                  disabled={disabled}
                  onChange={(event) =>
                    setBoolean("soundEnabled", event.currentTarget.checked)
                  }
                />
                <span className="switch-track" aria-hidden="true">
                  <span className="switch-thumb" />
                </span>
              </span>
            </label>

            {!IS_MOBILE && (
              <label className="setting-row">
                <span>
                  <strong>{t("settings.showWindow")}</strong>
                  <small>{t("settings.showWindowHint")}</small>
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={draft.showWindowOnReminder}
                    disabled={disabled}
                    onChange={(event) =>
                      setBoolean(
                        "showWindowOnReminder",
                        event.currentTarget.checked
                      )
                    }
                  />
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                </span>
              </label>
            )}

            {!IS_MOBILE && (
              <label className="setting-row">
                <span>
                  <strong>{t("settings.startMinimized")}</strong>
                  <small>{t("settings.startMinimizedHint")}</small>
                </span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={draft.startMinimized}
                    disabled={disabled}
                    onChange={(event) =>
                      setBoolean("startMinimized", event.currentTarget.checked)
                    }
                  />
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                </span>
              </label>
            )}

            <label className="setting-row">
              <span>
                <strong>{t("settings.tutorialOnStart")}</strong>
                <small>{t("settings.tutorialOnStartHint")}</small>
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={draft.showTutorialOnStart}
                  disabled={disabled}
                  onChange={(event) =>
                    setBoolean(
                      "showTutorialOnStart",
                      event.currentTarget.checked
                    )
                  }
                />
                <span className="switch-track" aria-hidden="true">
                  <span className="switch-thumb" />
                </span>
              </span>
            </label>

            <div className="setting-row setting-action-row">
              <span>
                <strong>{t("settings.tutorial")}</strong>
                <small>{t("settings.tutorialHint")}</small>
              </span>
              <button
                type="button"
                className="button button-ghost"
                disabled={disabled}
                onClick={() =>
                  beginClose(true, () => {
                    onClose();
                    onOpenTutorial();
                  })
                }
              >
                {t("settings.open")}
              </button>
            </div>

            <div className="snooze-row">
              <label htmlFor="snooze-minutes">
                <strong>{t("settings.snoozeDefault")}</strong>
                <small>{t("settings.snoozeHint")}</small>
              </label>
              <div className="number-field">
                <input
                  id="snooze-minutes"
                  type="number"
                  min={MIN_SNOOZE}
                  max={MAX_SNOOZE}
                  step={1}
                  value={draft.snoozeMinutes}
                  disabled={disabled}
                  onChange={(event) =>
                    setSnoozeMinutes(Number(event.currentTarget.value))
                  }
                  aria-invalid={errors.snoozeMinutes !== null}
                />
                <span>{t("common.minShort")}</span>
              </div>
            </div>
            {errors.snoozeMinutes && (
              <p className="field-error" role="alert">
                {errors.snoozeMinutes}
              </p>
            )}
          </section>

          <p className="settings-footnote">{t("settings.footnote")}</p>

          {error && (
            <div className="settings-error" role="alert">
              {error}
            </div>
          )}
          </form>
        </ScrollRegion>

        <footer className="settings-actions">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => beginClose()}
            disabled={disabled}
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            form="settings-preferences"
            className="button button-primary"
            disabled={disabled}
          >
            {saving ? t("common.saving") : t("common.save")}
          </button>
        </footer>
      </section>
    </div>
  );
}

function kindIcon(kind: ReminderKind) {
  switch (kind) {
    case "water":
      return <WaterIcon size={17} />;
    case "stretch":
      return <StretchIcon size={17} />;
    case "eyes":
      return <EyeIcon size={17} />;
  }
}

function cloneSettings(settings: Settings): Settings {
  return {
    ...settings,
    water: { ...settings.water },
    stretch: { ...settings.stretch },
    eyes: { ...settings.eyes }
  };
}

function replaceReminder(
  settings: Settings,
  kind: ReminderKind,
  config: Settings["water"]
): Settings {
  switch (kind) {
    case "water":
      return { ...settings, water: config };
    case "stretch":
      return { ...settings, stretch: config };
    case "eyes":
      return { ...settings, eyes: config };
  }
}

function waterPortionMl(bottleVolumeMl: number): number {
  const raw = Math.round((bottleVolumeMl * 2) / 5 / 25) * 25;
  return Math.min(250, Math.max(150, raw));
}

function waterSipCount(portionMl: number): number {
  return Math.max(1, Math.round(portionMl / 25));
}

function validate(
  settings: Settings,
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
): FormErrors {
  const next: FormErrors = { ...EMPTY_ERRORS };

  for (const kind of REMINDER_KINDS) {
    const minutes = settings[kind].intervalMinutes;
    if (
      !Number.isInteger(minutes) ||
      minutes < MIN_INTERVAL ||
      minutes > MAX_INTERVAL
    ) {
      next[kind] = t("settings.errorInterval", {
        min: MIN_INTERVAL,
        max: MAX_INTERVAL
      });
    }
  }

  if (
    !Number.isInteger(settings.snoozeMinutes) ||
    settings.snoozeMinutes < MIN_SNOOZE ||
    settings.snoozeMinutes > MAX_SNOOZE
  ) {
    next.snoozeMinutes = t("settings.errorSnooze", {
      min: MIN_SNOOZE,
      max: MAX_SNOOZE
    });
  }

  if (
    !Number.isInteger(settings.bottleVolumeMl) ||
    settings.bottleVolumeMl < MIN_BOTTLE ||
    settings.bottleVolumeMl > MAX_BOTTLE
  ) {
    next.bottleVolumeMl = t("settings.errorBottle", {
      min: MIN_BOTTLE,
      max: MAX_BOTTLE
    });
  }

  if (
    !Number.isInteger(settings.workdayStartMinutes) ||
    !Number.isInteger(settings.workdayEndMinutes) ||
    settings.workdayStartMinutes < 0 ||
    settings.workdayStartMinutes >= 24 * 60 ||
    settings.workdayEndMinutes < 0 ||
    settings.workdayEndMinutes > 24 * 60 ||
    (settings.workdayStartMode === "fixed" &&
      settings.workdayEndMinutes <= settings.workdayStartMinutes)
  ) {
    next.workday = t("settings.errorWorkday");
  }

  if (
    settings.dailyWaterLimitMl !== null &&
    (settings.dailyWaterLimitMl < 100 || settings.dailyWaterLimitMl > 10_000)
  ) {
    next.workday = t("settings.errorLimit");
  }

  return next;
}

function hasErrors(errors: FormErrors): boolean {
  return Object.values(errors).some((value) => value !== null);
}
