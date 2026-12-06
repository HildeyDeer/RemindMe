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

const STATUS_LABEL: Record<ReminderState["status"], string> = {
  active: "Активно",
  snoozed: "Отложено",
  paused: "Пауза",
  disabled: "Выключено"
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
  const statusLabel = activity ? "Сейчас" : STATUS_LABEL[reminder.status];
  const timingLabel = activity
    ? "Практика идёт"
    : reminder.status === "paused"
      ? "Таймер сохранён"
      : reminder.status === "snoozed" && reminder.snoozedUntil
        ? `До ${formatClock(reminder.snoozedUntil)}`
        : reminder.status === "active" && reminder.nextDueAt
          ? `До ${formatClock(reminder.nextDueAt)}`
          : "Нет расписания";

  return (
    <article className={`reminder-row kind-${reminder.kind}`}>
      <div className="reminder-head">
        <span className="kind-icon">{kindIcon(reminder.kind)}</span>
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
          <span className="timer-caption">{timingLabel}</span>
        </div>
        <span className={`status status-${reminder.status}`}>
          <span className="status-dot" aria-hidden="true" />
          {statusLabel}
        </span>
      </div>

      {activity && (
        <div className="activity">
          <div className="activity-topline">
            <span className="activity-label">Практика</span>
            <span className="activity-time">{formatRemaining(activityRemainingSeconds)}</span>
          </div>
          <p>{activity.instruction}</p>
          <div className="activity-track" aria-hidden="true">
            <span
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    ((activityRemainingSeconds ?? 0) / activity.durationSeconds) * 100
                  )
                )}%`
              }}
            />
          </div>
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
