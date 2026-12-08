import type { CSSProperties } from "react";

import {
  formatClock,
  formatShortDate,
  formatVolume,
  useI18n,
  type TranslationKey
} from "../i18n";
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

const HINTS: Record<ReminderState["kind"], TranslationKey> = {
  water: "hint.water",
  stretch: "hint.stretch",
  eyes: "hint.eyes"
};

const STATUS_ARIA: Record<ReminderState["status"], TranslationKey> = {
  active: "status.active",
  snoozed: "status.snoozed",
  paused: "status.paused",
  disabled: "status.disabled"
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
  const { t, language } = useI18n();
  const activity =
    reminder.activity &&
    activityRemainingSeconds !== null &&
    activityRemainingSeconds > 0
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
    ? t("status.practice")
    : reminder.status === "snoozed" && reminder.snoozedUntil
      ? t("status.until", {
          time: formatClock(reminder.snoozedUntil, language)
        })
      : reminder.status === "active" && reminder.nextDueAt
        ? t("status.until", {
            time: formatClock(reminder.nextDueAt, language)
          })
        : "";

  const activityProgress =
    activity && activityRemainingSeconds !== null
      ? Math.max(
          0,
          Math.min(1, activityRemainingSeconds / activity.durationSeconds)
        )
      : 1;
  const waterInterval = waterPlan?.intervalMinutes ?? 0;
  const totalSeconds = Math.max(
    1,
    (reminder.status === "snoozed"
      ? snoozeMinutes
      : reminder.kind === "water" && waterInterval > 0
        ? waterInterval
        : reminder.intervalMinutes) * 60
  );
  const timerProgress =
    displaySeconds === null
      ? 1
      : Math.max(0, Math.min(1, displaySeconds / totalSeconds));
  const ringProgress = activity
    ? activityProgress
    : reminder.status === "active" ||
        reminder.status === "paused" ||
        reminder.status === "snoozed"
      ? timerProgress
      : 1;
  const ringOffset = 100 * (1 - ringProgress);
  const nearing =
    !activity &&
    active &&
    reminder.status === "active" &&
    !globallyPaused &&
    displaySeconds !== null &&
    displaySeconds > 0 &&
    displaySeconds <= 60;
  const pulse = nearing ? (60 - displaySeconds) / 60 : 0;

  return (
    <article
      className={`reminder-row kind-${reminder.kind} status-${reminder.status} ${active ? "" : "is-disabled"}`}
      aria-label={`${reminder.label}: ${t(STATUS_ARIA[reminder.status])}`}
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
            {t(HINTS[reminder.kind])}
            {reminder.kind === "water"
              ? waterPlan && waterPlan.intervalMinutes > 0
                ? ` · ${t("interval.approx", {
                    minutes: waterPlan.intervalMinutes
                  })}`
                : ` · ${t("interval.workday")}`
              : ` · ${t("interval.every", {
                  minutes: reminder.intervalMinutes
                })}`}
          </p>
        </div>
        <label
          className="switch"
          title={
            reminder.enabled ? t("action.disable") : t("action.enable")
          }
        >
          <input
            type="checkbox"
            checked={reminder.enabled}
            disabled={busy}
            onChange={(event) => onToggle(event.currentTarget.checked)}
            aria-label={t("action.enableAria", { label: reminder.label })}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </label>
      </div>

      <div className={`reminder-main ${activity ? "is-active" : ""}`}>
        <div className="timer">
          <span
            className={`timer-value ${nearing ? "is-nearing" : ""}`}
            style={
              nearing
                ? ({ "--pulse": pulse.toFixed(3) } as CSSProperties)
                : undefined
            }
          >
            {active ? formatRemaining(displaySeconds) : "—"}
          </span>
          {timingLabel && <span className="timer-caption">{timingLabel}</span>}
        </div>
      </div>

      {reminder.kind === "water" && waterPlan && (
        <div className="water-plan">
          <span>
            {waterPlan.targetMl > waterPlan.bottleVolumeMl
              ? t("water.goal", {
                  amount: formatVolume(waterPlan.targetMl, language)
                })
              : t("water.bottle", {
                  amount: formatVolume(waterPlan.bottleVolumeMl, language)
                })}{" "}
            · {t("water.consumed", { ml: waterPlan.consumedMl })}
          </span>
          <span className={waterPlan.refillDue ? "needs-refill" : ""}>
            {waterPlanStatus(waterPlan, language, t)}
          </span>
        </div>
      )}

      {activity && (
        <div className="activity">
          <div className="activity-topline">
            <span className="activity-label">{t("practice.label")}</span>
            <span className="activity-time">
              {formatRemaining(activityRemainingSeconds)}
            </span>
          </div>
          <p>{activity.instruction}</p>
          <button
            type="button"
            className="activity-complete"
            disabled={busy}
            onClick={onCompleteActivity}
          >
            <CheckIcon size={15} />
            {t("practice.done")}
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
              ? t("action.resumeTimer")
              : globallyPaused
                ? t("action.globalPauseFirst")
                : t("action.pauseTimer")
          }
          aria-label={
            individuallyPaused ? t("aria.resumeTimer") : t("aria.pauseTimer")
          }
        >
          {individuallyPaused ? (
            <PlayIcon size={16} />
          ) : (
            <PauseIcon size={16} />
          )}
        </button>
        <button
          type="button"
          className="icon-action"
          disabled={busy || !active}
          onClick={onReset}
          title={t("action.resetTimer")}
          aria-label={t("action.resetTimer")}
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
          {t("action.snooze", { minutes: snoozeMinutes })}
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

function waterPlanStatus(
  plan: WaterPlan,
  language: "ru" | "en",
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
): string {
  if (plan.refillDue) {
    return t("water.refillDue");
  }
  if (plan.finished) {
    return t("water.finished");
  }

  const time = formatClock(plan.estimatedFinishAt, language);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (plan.finishesToday) {
    return t("water.remainingToday", { ml: plan.remainingMl, time });
  }

  const finish = new Date(plan.estimatedFinishAt);
  const sameAsTomorrow =
    finish.getDate() === tomorrow.getDate() &&
    finish.getMonth() === tomorrow.getMonth() &&
    finish.getFullYear() === tomorrow.getFullYear();

  if (sameAsTomorrow) {
    return t("water.remainingTomorrow", {
      ml: plan.remainingMl,
      time
    });
  }

  return t("water.remainingDate", {
    ml: plan.remainingMl,
    date: formatShortDate(plan.estimatedFinishAt, language),
    time
  });
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}
