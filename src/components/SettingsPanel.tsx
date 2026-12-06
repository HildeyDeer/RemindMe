import { useEffect, useState, type FormEvent } from "react";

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
  onSave: (settings: Settings) => Promise<boolean>;
}

type ErrorField = ReminderKind | "snoozeMinutes" | "bottleVolumeMl";
type FormErrors = Record<ErrorField, string | null>;

const EMPTY_ERRORS: FormErrors = {
  water: null,
  stretch: null,
  eyes: null,
  snoozeMinutes: null,
  bottleVolumeMl: null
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
  water: "200 мл каждый час в течение рабочего дня",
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
  onSave
}: SettingsPanelProps) {
  const [draft, setDraft] = useState<Settings>(() => cloneSettings(settings));
  const [errors, setErrors] = useState<FormErrors>(EMPTY_ERRORS);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy && !saving) {
        onClose();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose, saving]);

  useEffect(() => {
    document.documentElement.dataset.theme = draft.colorTheme;
    return () => {
      document.documentElement.dataset.theme = settings.colorTheme;
    };
  }, [draft.colorTheme, settings.colorTheme]);

  const disabled = busy || saving;
  const portion = waterPortionMl(draft.bottleVolumeMl);
  const portionPercent = Math.round((portion / draft.bottleVolumeMl) * 100);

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

  function setBoolean(
    key:
      | "alwaysOnTop"
      | "showNativeNotifications"
      | "showWindowOnReminder"
      | "soundEnabled"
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
    try {
      // pausedAll мог измениться из трея, пока панель была открыта.
      const ok = await onSave({
        ...draft,
        pausedAll: settings.pausedAll
      });
      if (ok) {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !disabled) {
          onClose();
        }
      }}
    >
      <section
        className="settings-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header className="settings-header">
          <div>
            <p className="eyebrow">Настройки</p>
            <h2 id="settings-title">Ритм дня</h2>
          </div>
          <button
            type="button"
            className="icon-action"
            onClick={onClose}
            disabled={disabled}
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

                {kind === "water" && (
                  <div className="interval-row bottle-row">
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
                )}

                {kind === "water" && (
                  <p className="portion-note">
                    Порция: {portion} мл · примерно {portionPercent}% бутылки
                  </p>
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
            onClick={onClose}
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

  return next;
}

function hasErrors(errors: FormErrors): boolean {
  return Object.values(errors).some((value) => value !== null);
}
