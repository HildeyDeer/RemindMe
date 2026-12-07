import { useEffect, useRef, useState, type FormEvent } from "react";

import type { ColorTheme, ReminderKind, Settings } from "../types";
import { REMINDER_KINDS } from "../types";
import {
  BottleIcon,
  CloseIcon,
  EyeIcon,
  StretchIcon,
  VolumeIcon,
  WaterIcon
} from "./Icons";
import { ScrollRegion } from "./ScrollRegion";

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

const REMINDER_NAMES: Record<ReminderKind, string> = {
  water: "Вода",
  stretch: "Разминка",
  eyes: "Глаза"
};

const REMINDER_HINTS: Record<ReminderKind, string> = {
  water: "Объём бутылки распределяется по рабочему дню",
  stretch: "2 минуты движения каждые 45 минут",
  eyes: "20 секунд вдаль каждые 20 минут"
};

const BOTTLE_OPTIONS = [
  { value: 350, label: "0,35 л" },
  { value: 500, label: "0,5 л" },
  { value: 750, label: "0,75 л" },
  { value: 1_000, label: "1 л" },
  { value: 1_500, label: "1,5 л" },
  { value: 2_000, label: "2 л" }
];

const DAILY_LIMIT_OPTIONS = [
  { value: 0, label: "Без лимита" },
  { value: 1_000, label: "1 л" },
  { value: 1_500, label: "1,5 л" },
  { value: 2_000, label: "2 л" },
  { value: 2_500, label: "2,5 л" },
  { value: 3_000, label: "3 л" }
];

const THEMES: Array<{ value: ColorTheme; label: string }> = [
  { value: "graphite", label: "Графит" },
  { value: "forest", label: "Хвоя" },
  { value: "plum", label: "Слива" }
];

export function SettingsPanel({
  settings,
  busy,
  error,
  onClose,
  onOpenTutorial,
  onSave
}: SettingsPanelProps) {
  const [draft, setDraft] = useState<Settings>(() => cloneSettings(settings));
  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const closedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);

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
  const sipsLabel = pluralize(sips, "глоток", "глотка", "глотков");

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

  function setBottleVolume(bottleVolumeMl: number) {
    clearError("bottleVolumeMl");
    setDraft((current) => ({ ...current, bottleVolumeMl }));
  }

  function setWorkdayStartMode(mode: Settings["workdayStartMode"]) {
    clearError("workday");
    setDraft((current) => ({ ...current, workdayStartMode: mode }));
  }

  function setWorkdayTime(
    key: "workdayStartMinutes" | "workdayEndMinutes",
    value: string
  ) {
    clearError("workday");
    const minutes = timeToMinutes(value);
    if (minutes === null) {
      return;
    }
    setDraft((current) => ({ ...current, [key]: minutes }));
  }

  function setDailyLimit(value: number) {
    setDraft((current) => ({
      ...current,
      dailyWaterLimitMl: value === 0 ? null : value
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

    const nextErrors = validate(draft);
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
          <h2 id="settings-title">Настройки</h2>
          <button
            type="button"
            className="icon-action"
            onClick={() => beginClose()}
            disabled={busy || saving}
            aria-label="Закрыть настройки"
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
              <span className="theme-picker-label">Тема</span>
              <div className="theme-options" role="radiogroup" aria-label="Цветовая тема">
                {THEMES.map((theme) => (
                  <button
                    key={theme.value}
                    type="button"
                    className="theme-option"
                    data-swatch={theme.value}
                    aria-pressed={draft.colorTheme === theme.value}
                    disabled={disabled}
                    onClick={() => setColorTheme(theme.value)}
                  >
                    <span className="theme-swatch" aria-hidden="true" />
                    <span>{theme.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <section className="settings-section">
            <h3>Напоминания</h3>
            <p className="section-hint">
              Интервалы и практики — общие ориентиры, а не персональная
              медицинская рекомендация.
            </p>

            {REMINDER_KINDS.map((kind) => (
              <div className="setting-reminder" key={kind}>
                <div className="setting-reminder-head">
                  <span className="settings-kind-icon">{kindIcon(kind)}</span>
                  <label className="setting-switch-label">
                    <span>{REMINDER_NAMES[kind]}</span>
                    <small>{REMINDER_HINTS[kind]}</small>
                  </label>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={draft[kind].enabled}
                      disabled={disabled}
                      onChange={(event) =>
                        setReminderEnabled(kind, event.currentTarget.checked)
                      }
                      aria-label={`Включить: ${REMINDER_NAMES[kind]}`}
                    />
                    <span className="switch-track" aria-hidden="true">
                      <span className="switch-thumb" />
                    </span>
                  </label>
                </div>

                {kind !== "water" && (
                  <div className="interval-row">
                    <label htmlFor={`interval-${kind}`}>Интервал</label>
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
                      <span>мин</span>
                    </div>
                  </div>
                )}

                {kind === "water" && (
                  <div className="bottle-settings">
                    <div className="bottle-settings-head">
                      <label htmlFor="bottle-volume">
                        <BottleIcon size={15} />
                        Бутылка
                      </label>
                      <select
                        id="bottle-volume"
                        value={draft.bottleVolumeMl}
                        disabled={disabled}
                        onChange={(event) =>
                          setBottleVolume(Number(event.currentTarget.value))
                        }
                      >
                        {BOTTLE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="bottle-hint">
                      Порция: {portion} мл · примерно {sips} {sipsLabel}
                    </p>

                    <div className="workday-row">
                      <label htmlFor="workday-start-mode">Начало</label>
                      <div className="workday-controls">
                        <select
                          id="workday-start-mode"
                          value={draft.workdayStartMode}
                          disabled={disabled}
                          onChange={(event) =>
                            setWorkdayStartMode(
                              event.currentTarget
                                .value as Settings["workdayStartMode"]
                            )
                          }
                        >
                          <option value="fixed">в определённое время</option>
                          <option value="appStart">с запуска приложения</option>
                        </select>
                        <input
                          type="time"
                          value={minutesToTime(draft.workdayStartMinutes)}
                          disabled={
                            disabled || draft.workdayStartMode === "appStart"
                          }
                          onChange={(event) =>
                            setWorkdayTime(
                              "workdayStartMinutes",
                              event.currentTarget.value
                            )
                          }
                          aria-label="Время начала рабочего дня"
                        />
                      </div>
                    </div>

                    <div className="workday-row">
                      <label htmlFor="workday-end">Конец</label>
                      <input
                        id="workday-end"
                        type="time"
                        value={minutesToTime(draft.workdayEndMinutes)}
                        disabled={disabled}
                        onChange={(event) =>
                          setWorkdayTime(
                            "workdayEndMinutes",
                            event.currentTarget.value
                          )
                        }
                        aria-label="Время окончания рабочего дня"
                      />
                    </div>

                    <div className="workday-row">
                      <label htmlFor="daily-water-limit">Дневной лимит</label>
                      <select
                        id="daily-water-limit"
                        value={draft.dailyWaterLimitMl ?? 0}
                        disabled={disabled}
                        onChange={(event) =>
                          setDailyLimit(Number(event.currentTarget.value))
                        }
                      >
                        {DAILY_LIMIT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <p className="bottle-explanation">
                      {draft.dailyWaterLimitMl === null
                        ? "Без лимита: объём бутылки растянется до конца рабочего дня."
                        : "С лимитом: приложение будет напоминать наполнить бутылку, пока не выполнена дневная цель."}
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

          <section className="settings-section">
            <h3>Поведение</h3>

            <label className="setting-row">
              <span>
                <strong>Окно поверх других</strong>
                <small>Оставлять RemindMe поверх остальных окон</small>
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

            <label className="setting-row">
              <span>
                <strong>Системные уведомления</strong>
                <small>Нативные уведомления Windows, macOS и Linux</small>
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

            <label className="setting-row">
              <span>
                <strong>
                  <VolumeIcon size={15} /> Звук
                </strong>
                <small>Короткий сигнал вместе с напоминанием</small>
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

            <label className="setting-row">
              <span>
                <strong>Показывать окно</strong>
                <small>Поднимать RemindMe при срабатывании</small>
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

            <label className="setting-row">
              <span>
                <strong>Запускать свёрнутым</strong>
                <small>Применится при следующем запуске</small>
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

            <label className="setting-row">
              <span>
                <strong>Обучение при запуске</strong>
                <small>Показывать короткий тур после старта приложения</small>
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
                <strong>Обучение</strong>
                <small>Посмотреть подсказки ещё раз</small>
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
                Открыть
              </button>
            </div>

            <div className="snooze-row">
              <label htmlFor="snooze-minutes">
                <strong>Отложить по умолчанию</strong>
                <small>Сколько минут ждать после кнопки «Отложить»</small>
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
                <span>мин</span>
              </div>
            </div>
            {errors.snoozeMinutes && (
              <p className="field-error" role="alert">
                {errors.snoozeMinutes}
              </p>
            )}
          </section>

          <p className="settings-footnote">
            Основа рекомендаций: правило 20–20–20 для глаз, регулярные
            микроперерывы для движения и ориентир 200 мл воды за один подход.
            Учитывайте своё состояние, нагрузку и рекомендации врача.
          </p>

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
            Отмена
          </button>
          <button
            type="submit"
            form="settings-preferences"
            className="button button-primary"
            disabled={disabled}
          >
            {saving ? "Сохраняем…" : "Сохранить"}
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

function minutesToTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours.toString().padStart(2, "0")}:${rest.toString().padStart(2, "0")}`;
}

function timeToMinutes(value: string): number | null {
  const [hoursRaw, minutesRaw] = value.split(":");
  const hours = Number(hoursRaw ?? "");
  const minutes = Number(minutesRaw ?? "");
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

function pluralize(
  count: number,
  one: string,
  few: string,
  many: string
): string {
  if (count % 10 === 1 && count % 100 !== 11) {
    return one;
  }
  if ([2, 3, 4].includes(count % 10) && !(count % 100 >= 12 && count % 100 <= 14)) {
    return few;
  }
  return many;
}

function validate(settings: Settings): FormErrors {
  const next: FormErrors = { ...EMPTY_ERRORS };

  for (const kind of REMINDER_KINDS) {
    const minutes = settings[kind].intervalMinutes;
    if (
      !Number.isInteger(minutes) ||
      minutes < MIN_INTERVAL ||
      minutes > MAX_INTERVAL
    ) {
      next[kind] = `Укажите целое число от ${MIN_INTERVAL} до ${MAX_INTERVAL}`;
    }
  }

  if (
    !Number.isInteger(settings.snoozeMinutes) ||
    settings.snoozeMinutes < MIN_SNOOZE ||
    settings.snoozeMinutes > MAX_SNOOZE
  ) {
    next.snoozeMinutes = `Укажите целое число от ${MIN_SNOOZE} до ${MAX_SNOOZE}`;
  }

  if (
    !Number.isInteger(settings.bottleVolumeMl) ||
    settings.bottleVolumeMl < MIN_BOTTLE ||
    settings.bottleVolumeMl > MAX_BOTTLE
  ) {
    next.bottleVolumeMl = `Объём должен быть от ${MIN_BOTTLE} до ${MAX_BOTTLE} мл`;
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
    next.workday = "Конец рабочего дня должен быть позже начала";
  }

  if (
    settings.dailyWaterLimitMl !== null &&
    (settings.dailyWaterLimitMl < 100 || settings.dailyWaterLimitMl > 10_000)
  ) {
    next.workday = "Дневной лимит должен быть от 100 до 10 000 мл";
  }

  return next;
}

function hasErrors(errors: FormErrors): boolean {
  return Object.values(errors).some((value) => value !== null);
}
