import type { ReminderState, WaterPlan } from "../types";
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
  waterPlan: WaterPlan | null;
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
  waterPlan,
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

  const activityProgress =
    activity && activityRemainingSeconds !== null
      ? Math.max(
          0,
          Math.min(1, activityRemainingSeconds / activity.durationSeconds)
        )
      : 1;
  const ringOffset = 100 * (1 - activityProgress);

  return (
    <article
      className={`reminder-row kind-${reminder.kind} status-${reminder.status} ${active ? "" : "is-disabled"}`}
      aria-label={`${reminder.label}: ${STATUS_ARIA[reminder.status]}`}
    >
      <div className="reminder-head">
        <span className="kind-icon-wrap">
          <svg className="status-ring" viewBox="0 0 44 44" aria-hidden="true">
            <rect
              className="status-ring-track"
              x="2"
              y="2"
              width="40"
              height="40"
              rx="11"
              pathLength={100}
            />
            <rect
              className="status-ring-value"
              x="2"
              y="2"
              width="40"
              height="40"
              rx="11"
              pathLength={100}
              strokeDasharray={100}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <span className="kind-icon">{kindIcon(reminder.kind)}</span>
        </span>
        <div className="kind-copy">
          <h2>{reminder.label}</h2>
          <p>
            {HINTS[reminder.kind]}
            {reminder.kind === "water"
              ? waterPlan
                ? ` · примерно каждые ${waterPlan.intervalMinutes} мин`
                : " · по рабочему дню"
              : ` · каждые ${reminder.intervalMinutes} мин`}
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

      {reminder.kind === "water" && waterPlan && (
        <div className="water-plan">
          <span>
            {waterPlan.targetMl > waterPlan.bottleVolumeMl
              ? `Цель ${formatLiters(waterPlan.targetMl)}`
              : `Бутылка ${formatLiters(waterPlan.bottleVolumeMl)}`}{" "}
            · выпито {waterPlan.consumedMl} мл
          </span>
          <span className={waterPlan.refillDue ? "needs-refill" : ""}>
            {waterPlanStatus(waterPlan)}
          </span>
        </div>
      )}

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

function formatLiters(milliliters: number): string {
  if (milliliters % 1000 === 0) {
    return `${milliliters / 1000} л`;
  }
  return `${(milliliters / 1000).toFixed(2).replace(/0$/, "").replace(".", ",")} л`;
}

function waterPlanStatus(plan: WaterPlan): string {
  if (plan.refillDue) {
    return "Пора наполнить бутылку";
  }
  if (plan.finished) {
    return "Норма воды выполнена";
  }

  const finish = new Date(plan.estimatedFinishAt);
  const time = formatClock(plan.estimatedFinishAt);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (plan.finishesToday) {
    return `Осталось ${plan.remainingMl} мл · до ${time}`;
  }

  const sameAsTomorrow =
    finish.getDate() === tomorrow.getDate() &&
    finish.getMonth() === tomorrow.getMonth() &&
    finish.getFullYear() === tomorrow.getFullYear();

  if (sameAsTomorrow) {
    return `Осталось ${plan.remainingMl} мл · завтра до ${time}`;
  }

  const date = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit"
  }).format(finish);
  return `Осталось ${plan.remainingMl} мл · ${date} до ${time}`;
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}
