import type { ReminderState } from "../types";

interface ReminderCardProps {
  reminder: ReminderState;
  remainingSeconds: number | null;
  snoozeMinutes: number;
  busy: boolean;
  paused: boolean;
  highlighted: boolean;
  onToggle: (enabled: boolean) => void;
  onReset: () => void;
  onSnooze: () => void;
}

const META: Record<
  ReminderState["kind"],
  { icon: string; hint: string }
> = {
  water: {
    icon: "💧",
    hint: "Небольшой перерыв на стакан воды"
  },
  stretch: {
    icon: "🧘",
    hint: "Встаньте, разомните шею и плечи"
  },
  eyes: {
    icon: "👀",
    hint: "Правило 20–20–20: взгляд вдаль на 20 секунд"
  }
};

const STATUS_LABEL: Record<ReminderState["status"], string> = {
  active: "Активно",
  snoozed: "Отложено",
  paused: "На паузе",
  disabled: "Выключено"
};

export function ReminderCard({
  reminder,
  remainingSeconds,
  snoozeMinutes,
  busy,
  paused,
  highlighted,
  onToggle,
  onReset,
  onSnooze
}: ReminderCardProps) {
  const meta = META[reminder.kind];
  const isActive = reminder.status !== "disabled";
  const classes = [
    "reminder-card",
    `kind-${reminder.kind}`,
    `status-${reminder.status}`,
    highlighted ? "is-highlighted" : ""
  ]
    .filter(Boolean)
    .join(" ");

  let timingLabel = "Напоминание выключено";
  if (reminder.status === "paused") {
    timingLabel = "Таймер заморожен на паузе";
  } else if (reminder.status === "snoozed" && reminder.snoozedUntil) {
    timingLabel = `Отложено до ${formatClock(reminder.snoozedUntil)}`;
  } else if (reminder.status === "active" && reminder.nextDueAt) {
    timingLabel = `Следующее в ${formatClock(reminder.nextDueAt)}`;
  }

  return (
    <article
      className={classes}
      aria-label={`${reminder.label}: ${STATUS_LABEL[reminder.status]}`}
    >
      <div className="card-topline">
        <div className="card-identity">
          <span className="card-icon" aria-hidden="true">
            {meta.icon}
          </span>
          <div>
            <h2>{reminder.label}</h2>
            <p>{meta.hint}</p>
          </div>
        </div>

        <label
          className="switch"
          title={reminder.enabled ? "Выключить" : "Включить"}
        >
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

      <div className="card-timing">
        <div>
          <span className="timing-caption">
            {reminder.status === "snoozed"
              ? "Повторный сигнал через"
              : "До напоминания"}
          </span>
          <strong className="timing-value">
            {isActive ? formatRemaining(remainingSeconds) : "—"}
          </strong>
        </div>
        <span className={`status-chip status-${reminder.status}`}>
          {STATUS_LABEL[reminder.status]}
        </span>
      </div>

      <div className="card-meta">
        <span>{timingLabel}</span>
        <span>каждые {reminder.intervalMinutes} мин</span>
      </div>

      {reminder.lastFiredAt !== null && (
        <div className="last-fired">
          Последний сигнал: {formatClock(reminder.lastFiredAt)}
        </div>
      )}

      <div className="card-actions">
        <button
          type="button"
          className="button button-ghost"
          disabled={busy || !reminder.enabled}
          onClick={onReset}
        >
          Сбросить
        </button>
        <button
          type="button"
          className="button button-soft"
          disabled={busy || !reminder.enabled || paused}
          onClick={onSnooze}
          title={
            paused
              ? "Сначала снимите глобальную паузу"
              : `Отложить на ${snoozeMinutes} мин`
          }
        >
          Отложить {snoozeMinutes} мин
        </button>
      </div>
    </article>
  );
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
