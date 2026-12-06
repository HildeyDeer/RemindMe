import type { ReminderState } from "../types";
import {
  CheckIcon,
  ClockIcon,
  EyeIcon,
  PauseIcon,
  PlayIcon,
  ResetIcon,
  StretchIcon,
  WaterIcon
} from "./Icons";

interface ReminderCardProps {
  reminder: ReminderState;
  remainingSeconds: number | null;
  activityRemainingSeconds: number | null;
  snoozeMinutes: number;
  busy: boolean;
  paused: boolean;
  onToggle: (enabled: boolean) => void;
  onPauseToggle: () => void;
  onReset: () => void;
  onSnooze: () => void;
  onCompleteActivity: () => void;
}

const HINTS: Record<ReminderState["kind"], string> = {
  water: "Порция воды и короткая пауза",
  stretch: "Две минуты движения",
  eyes: "Двадцать секунд вдаль"
};

const STATUS_ARIA: Record<ReminderState["status"], string> = {
  active: "активен",
  snoozed: "отложен",
  paused: "на паузе",
  disabled: "выключен"
};

export function ReminderCard({
  reminder,
  remainingSeconds,
  activityRemainingSeconds,
  snoozeMinutes,
  busy,
  paused,
  onToggle,
  onPauseToggle,
  onReset,
  onSnooze,
  onCompleteActivity
}: ReminderCardProps) {
  const activity =
    reminder.activity && activityRemainingSeconds !== null && activityRemainingSeconds > 0
      ? reminder.activity
      : null;
  const active = reminder.enabled;
  const globallyPaused = paused;
  const individuallyPaused =
    reminder.status === "paused" && reminder.pauseReason === "individual";
  const canPause = active && !globallyPaused;
  const snoozeDisabled =
    busy || !active || reminder.status === "paused" || globallyPaused;

  const displaySeconds = activity ? activityRemainingSeconds : remainingSeconds;
  const timingLabel = activity
    ? "Практика идёт"
    : reminder.status === "snoozed" && reminder.snoozedUntil
      ? `До ${formatClock(reminder.snoozedUntil)}`
      : reminder.status === "active" && reminder.nextDueAt
        ? `До ${formatClock(reminder.nextDueAt)}`
        : "";

  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const activityProgress =
    activity && activityRemainingSeconds !== null
      ? Math.max(
          0,
          Math.min(1, activityRemainingSeconds / activity.durationSeconds)
        )
      : 1;
  const ringOffset = ringCircumference * (1 - activityProgress);

  return (
    <article
      className={`reminder-row kind-${reminder.kind} status-${reminder.status} ${active ? "" : "is-disabled"}`}
      aria-label={`${reminder.label}: ${STATUS_ARIA[reminder.status]}`}
    >
      <div className="reminder-head">
        <span className="kind-icon-wrap">
          <svg className="status-ring" viewBox="0 0 44 44" aria-hidden="true">
            <circle
              className="status-ring-track"
              cx="22"
              cy="22"
              r={ringRadius}
            />
            <circle
              className="status-ring-value"
              cx="22"
              cy="22"
              r={ringRadius}
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <span className="kind-icon">{kindIcon(reminder.kind)}</span>
        </span>
        <div className="kind-copy">
          <h2>{reminder.label}</h2>
          <p>
            {HINTS[reminder.kind]} · каждые {reminder.intervalMinutes} мин
          </p>
        </div>
        <label className="switch" title={reminder.enabled ? "Выключить" : "Включить"}>
          <input
            type="checkbox"
            checked={reminder.enabled}
            disabled={busy}
            onChange={(event) => onToggle(event.currentTarget.checked)}
            aria-label={`Включить напоминание «${reminder.label}»`}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </label>
      </div>

      <div className={`reminder-main ${activity ? "is-active" : ""}`}>
        <div className="timer">
          <span className="timer-value">
            {active ? formatRemaining(displaySeconds) : "—"}
          </span>
          {timingLabel && <span className="timer-caption">{timingLabel}</span>}
        </div>
      </div>

      {activity && (
        <div className="activity">
          <div className="activity-topline">
            <span className="activity-label">Практика</span>
            <span className="activity-time">{formatRemaining(activityRemainingSeconds)}</span>
          </div>
          <p>{activity.instruction}</p>
          <button
            type="button"
            className="activity-complete"
            disabled={busy}
            onClick={onCompleteActivity}
          >
            <CheckIcon size={15} />
            Готово
          </button>
        </div>
      )}

      <div className="reminder-actions">
        <button
          type="button"
          className="icon-action"
          disabled={busy || !canPause}
          onClick={onPauseToggle}
          title={
            individuallyPaused
              ? "Продолжить таймер"
              : globallyPaused
                ? "Сначала снимите общую паузу"
                : "Поставить на паузу, сохранив время"
          }
          aria-label={individuallyPaused ? "Продолжить таймер" : "Поставить на паузу"}
        >
          {individuallyPaused ? <PlayIcon size={16} /> : <PauseIcon size={16} />}
        </button>
        <button
          type="button"
          className="icon-action"
          disabled={busy || !active}
          onClick={onReset}
          title="Сбросить таймер"
          aria-label="Сбросить таймер"
        >
          <ResetIcon size={16} />
        </button>
        <button
          type="button"
          className="snooze-action"
          disabled={snoozeDisabled}
          onClick={onSnooze}
        >
          <ClockIcon size={15} />
          Отложить {snoozeMinutes} мин
        </button>
      </div>
    </article>
  );
}

function kindIcon(kind: ReminderState["kind"]) {
  switch (kind) {
    case "water":
      return <WaterIcon size={19} />;
    case "stretch":
      return <StretchIcon size={19} />;
    case "eyes":
      return <EyeIcon size={19} />;
  }
}

function formatRemaining(seconds: number | null): string {
  if (seconds === null) {
    return "--:--";
  }

  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3_600);
  const minutes = Math.floor((safe % 3_600) / 60);
  const rest = safe % 60;

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(rest)}`;
  }
  return `${pad(minutes)}:${pad(rest)}`;
}

function formatClock(timestamp: number): string {
  return new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(timestamp));
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}
