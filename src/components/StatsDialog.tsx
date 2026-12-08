import { useEffect, useState } from "react";

import {
  activateLicense,
  deactivateLicense,
  getLicenseStatus,
  getStats
} from "../api";
import { useI18n } from "../i18n";
import type { LicenseStatus, Stats, StatsDay } from "../types";
import { DialogFrame } from "./DialogFrame";
import { StatsIcon } from "./Icons";

const COPY = {
  ru: {
    title: "Статистика",
    kicker: "RemindMe Pro",
    close: "Закрыть",
    proTitle: "Подробная статистика",
    proText:
      "Графики воды, серии дней и активность доступны по ключу Pro. Ключ проверяется офлайн и хранится только на этом устройстве.",
    key: "Ключ Pro",
    placeholder: "RM1...",
    activate: "Активировать",
    activating: "Проверяю…",
    invalid: "Ключ не подошёл или истёк.",
    deactivate: "Отключить ключ",
    active: "Pro активен",
    license: "Лицензия",
    today: "Сегодня",
    water: "Вода",
    goal: "Цель",
    streak: "Серия",
    days7: "7 дней",
    days30: "30 дней",
    total: "Всего",
    average: "В среднем",
    goalDays: "Дней с целью",
    activities: "Активность",
    stretch: "Разминка",
    eyes: "Глаза",
    fired: "Напоминания",
    waterChart: "Вода по дням",
    hourly: "Вода по часам",
    noData: "Пока нет данных. Выполните первое напоминание.",
    liters: "л",
    ml: "мл",
    portions: "порций",
    firedShort: "сигналов"
  },
  en: {
    title: "Statistics",
    kicker: "RemindMe Pro",
    close: "Close",
    proTitle: "Detailed statistics",
    proText:
      "Water charts, streaks and activity insights are unlocked with a Pro key. The key is verified offline and stored only on this device.",
    key: "Pro key",
    placeholder: "RM1...",
    activate: "Activate",
    activating: "Checking…",
    invalid: "The key is invalid or expired.",
    deactivate: "Remove key",
    active: "Pro is active",
    license: "License",
    today: "Today",
    water: "Water",
    goal: "Goal",
    streak: "Streak",
    days7: "7 days",
    days30: "30 days",
    total: "Total",
    average: "Average",
    goalDays: "Goal days",
    activities: "Activity",
    stretch: "Stretch",
    eyes: "Eyes",
    fired: "Reminders",
    waterChart: "Water by day",
    hourly: "Water by hour",
    noData: "No data yet. Complete your first reminder.",
    liters: "L",
    ml: "ml",
    portions: "portions",
    firedShort: "signals"
  }
} as const;

export function StatsDialog({ onClose }: { onClose: () => void }) {
  const { language } = useI18n();
  const copy = COPY[language];
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [days, setDays] = useState(7);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const current = await getLicenseStatus();
        if (cancelled) {
          return;
        }
        setStatus(current);
        if (current.active) {
          const data = await getStats(days);
          if (!cancelled) {
            setStats(data);
          }
        }
      } catch {
        if (!cancelled) {
          setError(copy.invalid);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [copy.invalid]);

  async function activate() {
    const value = key.trim();
    if (!value || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await activateLicense(value);
      setStatus(next);
      if (next.active) {
        setKey("");
        setStats(await getStats(days));
      }
    } catch {
      setError(copy.invalid);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    setBusy(true);
    setError(null);
    try {
      setStatus(await deactivateLicense());
      setStats(null);
    } catch {
      setError(copy.invalid);
    } finally {
      setBusy(false);
    }
  }

  async function changeDays(next: number) {
    setDays(next);
    if (!status?.active) {
      return;
    }
    setBusy(true);
    try {
      setStats(await getStats(next));
    } catch {
      setError(copy.invalid);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogFrame
      title={copy.title}
      kicker={copy.kicker}
      onClose={onClose}
      footer={(requestClose) => (
        <button type="button" className="button button-primary" onClick={requestClose}>
          {copy.close}
        </button>
      )}
    >
      {loading ? (
        <p className="stats-loading">RemindMe…</p>
      ) : !status?.active ? (
        <div className="stats-gate">
          <div className="stats-gate-icon">
            <StatsIcon size={22} />
          </div>
          <h3>{copy.proTitle}</h3>
          <p>{copy.proText}</p>
          <div className="stats-gate-form">
            <label>
              <span>{copy.key}</span>
              <input
                type="text"
                value={key}
                placeholder={copy.placeholder}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                onChange={(event) => {
                  setKey(event.currentTarget.value);
                  setError(null);
                }}
              />
            </label>
            <button
              type="button"
              className="button button-primary"
              disabled={busy || key.trim().length === 0}
              onClick={() => void activate()}
            >
              {busy ? copy.activating : copy.activate}
            </button>
          </div>
          {error && <p className="field-error">{error}</p>}
          <div className="stats-teaser" aria-hidden="true">
            <span style={{ height: "38%" }} />
            <span style={{ height: "62%" }} />
            <span style={{ height: "48%" }} />
            <span style={{ height: "82%" }} />
            <span style={{ height: "70%" }} />
            <span style={{ height: "95%" }} />
            <span style={{ height: "58%" }} />
          </div>
        </div>
      ) : stats ? (
        <div className="stats-content">
          <div className="stats-toolbar">
            <div className="stats-badge">
              <StatsIcon size={14} />
              {copy.active}
            </div>
            <div className="stats-range">
              <button
                type="button"
                className={days === 7 ? "is-active" : ""}
                onClick={() => void changeDays(7)}
              >
                {copy.days7}
              </button>
              <button
                type="button"
                className={days === 30 ? "is-active" : ""}
                onClick={() => void changeDays(30)}
              >
                {copy.days30}
              </button>
            </div>
          </div>

          <div className="stats-summary">
            <SummaryCard
              label={copy.today}
              value={`${formatMl(stats.todayWaterMl, copy)}`}
              detail={`${copy.goal} ${formatMl(stats.todayGoalMl, copy)}`}
              accent="water"
            />
            <SummaryCard
              label={copy.streak}
              value={`${stats.streak}`}
              detail={copy.goalDays}
              accent="accent"
            />
            <SummaryCard
              label={copy.average}
              value={formatMl(stats.averageWaterMl, copy)}
              detail={`${stats.goalDays}/${stats.days} ${copy.goalDays.toLowerCase()}`}
              accent="stretch"
            />
          </div>

          <section className="stats-section">
            <header>
              <h4>{copy.waterChart}</h4>
              <span>{formatLiters(stats.totalWaterMl, copy)}</span>
            </header>
            <WaterBars entries={stats.entries} goal={stats.todayGoalMl} />
          </section>

          <section className="stats-section">
            <header>
              <h4>{copy.activities}</h4>
              <span>{stats.totalFired} {copy.firedShort}</span>
            </header>
            <ActivityBars
              stretch={stats.totalStretch}
              eyes={stats.totalEyes}
              fired={stats.totalFired}
              copy={copy}
            />
          </section>

          <section className="stats-section">
            <header>
              <h4>{copy.hourly}</h4>
              <span>{stats.todayPortions} {copy.portions}</span>
            </header>
            <HourlyBars values={stats.hourly} />
          </section>

          <div className="stats-license">
            <div>
              <strong>{copy.license}</strong>
              <span>{status.id ?? status.plan ?? copy.active}</span>
            </div>
            <button
              type="button"
              className="button button-ghost"
              disabled={busy}
              onClick={() => void deactivate()}
            >
              {copy.deactivate}
            </button>
          </div>
          {error && <p className="field-error">{error}</p>}
        </div>
      ) : (
        <p className="stats-loading">{copy.noData}</p>
      )}
    </DialogFrame>
  );
}

function SummaryCard({
  label,
  value,
  detail,
  accent
}: {
  label: string;
  value: string;
  detail: string;
  accent: "water" | "accent" | "stretch";
}) {
  return (
    <div className={`stats-card stats-card-${accent}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </div>
  );
}

function WaterBars({ entries, goal }: { entries: StatsDay[]; goal: number }) {
  const max = Math.max(goal, ...entries.map((entry) => entry.waterMl), 1);
  const width = 320;
  const height = 150;
  const gap = 5;
  const barWidth = Math.max(4, (width - gap * (entries.length - 1)) / entries.length);
  const goalY = height - 24 - (goal / max) * (height - 36);

  return (
    <svg className="stats-chart" viewBox={`0 0 ${width} ${height}`} role="img">
      <defs>
        <linearGradient id="water-bar-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--water)" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      {goal > 0 && (
        <line
          x1="0"
          x2={width}
          y1={goalY}
          y2={goalY}
          stroke="var(--accent)"
          strokeDasharray="4 5"
          strokeOpacity="0.45"
        />
      )}
      {entries.map((entry, index) => {
        const barHeight = Math.max(
          entry.waterMl > 0 ? 3 : 0,
          (entry.waterMl / max) * (height - 40)
        );
        const x = index * (barWidth + gap);
        return (
          <g key={entry.date}>
            <rect
              x={x}
              y={height - 24 - barHeight}
              width={barWidth}
              height={barHeight}
              rx={Math.min(5, barWidth / 2)}
              fill="url(#water-bar-gradient)"
            />
            <text
              x={x + barWidth / 2}
              y={height - 7}
              textAnchor="middle"
              fill="var(--faint)"
              fontSize="8"
            >
              {entry.date.slice(8)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ActivityBars({
  stretch,
  eyes,
  fired,
  copy
}: {
  stretch: number;
  eyes: number;
  fired: number;
  copy: { stretch: string; eyes: string; fired: string }
}) {
  const max = Math.max(stretch, eyes, fired, 1);
  return (
    <div className="stats-activity">
      {[
        { label: copy.stretch, value: stretch, className: "stretch" },
        { label: copy.eyes, value: eyes, className: "eyes" },
        { label: copy.fired, value: fired, className: "water" }
      ].map((item) => (
        <div className="stats-activity-row" key={item.label}>
          <span>{item.label}</span>
          <div className="stats-activity-track">
            <i
              className={`stats-activity-fill is-${item.className}`}
              style={{ width: `${Math.max(3, (item.value / max) * 100)}%` }}
            />
          </div>
          <strong>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

function HourlyBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="stats-hourly">
      {values.map((value, hour) => (
        <div className="stats-hour" key={hour}>
          <span style={{ height: `${Math.max(2, (value / max) * 100)}%` }} />
          {hour % 6 === 0 && <small>{hour}</small>}
        </div>
      ))}
    </div>
  );
}

function formatMl(
  value: number,
  copy: { liters: string; ml: string }
): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(2)} ${copy.liters}`;
  }
  return `${value} ${copy.ml}`;
}

function formatLiters(
  value: number,
  copy: { liters: string }
): string {
  return `${(value / 1000).toFixed(1)} ${copy.liters}`;
}
