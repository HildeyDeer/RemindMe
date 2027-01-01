import { useEffect, useRef, useState } from "react";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";

import {
  activateLicense,
  deactivateLicense,
  exportStatsFile,
  exportStatsJson,
  getLicenseStatus,
  getStats,
  importStatsFile,
  importStatsJson
} from "../api";
import { useI18n } from "../i18n";
import { IS_MOBILE } from "../platform";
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
    trend: "Активность по дням",
    doneSeries: "Практики",
    firedSeries: "Сигналы",
    bestDay: "Лучший день",
    goalLine: "цель",
    noData: "Пока нет данных. Выполните первое напоминание.",
    liters: "л",
    ml: "мл",
    portions: "порций",
    firedShort: "сигналов",
    daysShort: "дн.",
    export: "Экспорт",
    import: "Импорт",
    exported: "Файл статистики сохранён.",
    exportedClipboard: "JSON статистики скопирован в буфер обмена.",
    imported: "Статистика импортирована.",
    exportFailed: "Не удалось экспортировать статистику.",
    importFailed: "Не удалось импортировать статистику."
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
    trend: "Activity by day",
    doneSeries: "Practices",
    firedSeries: "Signals",
    bestDay: "Best day",
    goalLine: "goal",
    noData: "No data yet. Complete your first reminder.",
    liters: "L",
    ml: "ml",
    portions: "portions",
    firedShort: "signals",
    daysShort: "days",
    export: "Export",
    import: "Import",
    exported: "Statistics file saved.",
    exportedClipboard: "Statistics JSON copied to the clipboard.",
    imported: "Statistics imported.",
    exportFailed: "Could not export statistics.",
    importFailed: "Could not import statistics."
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
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  async function reloadStats() {
    setStats(await getStats(days));
  }

  async function handleExport() {
    setBusy(true);
    setNotice(null);
    try {
      if (IS_MOBILE) {
        const json = await exportStatsJson();
        const copied = await copyText(json);
        setNotice(copied ? copy.exportedClipboard : copy.exportFailed);
      } else {
        const path = await saveDialog({
          defaultPath: "remindme-stats.json",
          filters: [{ name: "JSON", extensions: ["json"] }]
        });
        if (!path) {
          return;
        }
        await exportStatsFile(path);
        setNotice(copy.exported);
      }
    } catch {
      setNotice(copy.exportFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleImport() {
    setNotice(null);
    if (IS_MOBILE) {
      fileInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      const path = await openDialog({
        multiple: false,
        filters: [{ name: "JSON", extensions: ["json"] }]
      });
      if (!path || Array.isArray(path)) {
        return;
      }
      await importStatsFile(path);
      await reloadStats();
      setNotice(copy.imported);
    } catch {
      setNotice(copy.importFailed);
    } finally {
      setBusy(false);
    }
  }

  async function handleFilePicked(file: File | undefined) {
    if (!file) {
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const json = await file.text();
      await importStatsJson(json);
      await reloadStats();
      setNotice(copy.imported);
    } catch {
      setNotice(copy.importFailed);
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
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
            <div className="stats-actions">
              <button
                type="button"
                className="stats-action-button"
                disabled={busy}
                onClick={() => void handleExport()}
              >
                {copy.export}
              </button>
              <button
                type="button"
                className="stats-action-button"
                disabled={busy}
                onClick={() => void handleImport()}
              >
                {copy.import}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(event) => void handleFilePicked(event.currentTarget.files?.[0])}
              />
            </div>
          </div>

          <StatsHero key={`hero-${stats.days}`} stats={stats} copy={copy} />

          <div className="stats-summary">
            <SummaryCard
              label={copy.average}
              value={formatMl(stats.averageWaterMl, copy)}
              detail={`${stats.goalDays}/${stats.days} ${copy.goalDays.toLowerCase()}`}
              accent="accent"
            />
            <SummaryCard
              label={copy.activities}
              value={`${stats.totalStretch + stats.totalEyes}`}
              detail={`${copy.stretch} ${stats.totalStretch} · ${copy.eyes} ${stats.totalEyes}`}
              accent="stretch"
            />
            <SummaryCard
              label={copy.fired}
              value={`${stats.totalFired}`}
              detail={`${stats.days} ${copy.daysShort}`}
              accent="water"
            />
            <SummaryCard
              label={copy.bestDay}
              value={formatMl(bestDayWater(stats.entries), copy)}
              detail={bestDayDate(stats.entries)}
              accent="accent"
            />
          </div>

          <section className="stats-section">
            <header>
              <h4>{copy.waterChart}</h4>
              <span>{formatLiters(stats.totalWaterMl, copy)}</span>
            </header>
            <WaterBars
              key={`water-${stats.days}`}
              entries={stats.entries}
              goal={stats.todayGoalMl}
              copy={copy}
            />
          </section>

          <section className="stats-section">
            <header>
              <h4>{copy.trend}</h4>
              <span>{stats.totalStretch + stats.totalEyes} {copy.doneSeries.toLowerCase()}</span>
            </header>
            <ActivityTrend
              key={`trend-${stats.days}`}
              entries={stats.entries}
              copy={copy}
            />
          </section>

          <section className="stats-section">
            <header>
              <h4>{copy.activities}</h4>
              <span>{stats.totalFired} {copy.firedShort}</span>
            </header>
            <ActivityBars
              key={`activity-${stats.days}`}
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
            <HourlyBars key={`hourly-${stats.days}`} values={stats.hourly} />
          </section>

          {notice && <p className="stats-notice">{notice}</p>}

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

function StatsHero({
  stats,
  copy
}: {
  stats: Stats;
  copy: (typeof COPY)["ru"] | (typeof COPY)["en"];
}) {
  const percent =
    stats.todayGoalMl > 0
      ? Math.min(100, Math.round((stats.todayWaterMl / stats.todayGoalMl) * 100))
      : 0;
  return (
    <section className="stats-hero">
      <GoalRing percent={percent} />
      <div className="stats-hero-text">
        <span>{copy.today}</span>
        <strong>
          {formatMl(stats.todayWaterMl, copy)} / {formatMl(stats.todayGoalMl, copy)}
        </strong>
        <small>
          {copy.streak}: {stats.streak} · {stats.todayPortions} {copy.portions}
        </small>
      </div>
    </section>
  );
}

function GoalRing({ percent }: { percent: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    setShown(0);
    const frame = window.requestAnimationFrame(() => setShown(percent));
    return () => window.cancelAnimationFrame(frame);
  }, [percent]);

  return (
    <svg className="stats-ring" viewBox="0 0 96 96" role="img" aria-label={`${percent}%`}>
      <circle cx="48" cy="48" r="38" className="stats-ring-track" />
      <circle
        cx="48"
        cy="48"
        r="38"
        className="stats-ring-value"
        pathLength={100}
        strokeDasharray={`${shown} ${100 - shown}`}
        transform="rotate(-90 48 48)"
        style={{ opacity: shown > 0 ? 1 : 0 }}
      />
      <text x="48" y="54" textAnchor="middle" className="stats-ring-text">
        {percent}%
      </text>
    </svg>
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

function WaterBars({
  entries,
  goal,
  copy
}: {
  entries: StatsDay[];
  goal: number;
  copy: { goalLine: string };
}) {
  const max = Math.max(goal, ...entries.map((entry) => entry.waterMl), 1);
  const width = 320;
  const height = 160;
  const top = 12;
  const bottom = 26;
  const plotHeight = height - top - bottom;
  const gap = 4;
  const barWidth = Math.max(3, (width - gap * (entries.length - 1)) / entries.length);
  const goalY = height - bottom - (goal / max) * plotHeight;
  const average =
    entries.length > 0
      ? entries.reduce((sum, entry) => sum + entry.waterMl, 0) / entries.length
      : 0;
  const averageY = height - bottom - (average / max) * plotHeight;
  const grid = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg className="stats-chart" viewBox={`0 0 ${width} ${height}`} role="img">
      <defs>
        <linearGradient id="water-bar-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--water)" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.4" />
        </linearGradient>
        <linearGradient id="water-bar-goal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-strong)" />
          <stop offset="100%" stopColor="var(--water)" stopOpacity="0.75" />
        </linearGradient>
      </defs>
      {grid.map((part) => {
        const y = top + plotHeight * part;
        return (
          <line
            key={part}
            x1="0"
            x2={width}
            y1={y}
            y2={y}
            stroke="var(--border)"
            strokeOpacity="0.55"
            strokeWidth="0.7"
          />
        );
      })}
      {goal > 0 && (
        <line
          x1="0"
          x2={width}
          y1={goalY}
          y2={goalY}
          stroke="var(--accent)"
          strokeDasharray="4 4"
          strokeOpacity="0.7"
        />
      )}
      {goal > 0 && (
        <text x={width - 2} y={Math.max(9, goalY - 3)} textAnchor="end" className="stats-chart-label">
          {copy.goalLine}
        </text>
      )}
      {average > 0 && (
        <line
          x1="0"
          x2={width}
          y1={averageY}
          y2={averageY}
          stroke="var(--water)"
          strokeDasharray="2 4"
          strokeOpacity="0.55"
        />
      )}
      {entries.map((entry, index) => {
        const barHeight = Math.max(
          entry.waterMl > 0 ? 3 : 0,
          (entry.waterMl / max) * plotHeight
        );
        const x = index * (barWidth + gap);
        const reached = goal > 0 && entry.waterMl >= goal;
        return (
          <g key={entry.date}>
            <rect
              className="stats-bar"
              x={x}
              y={height - bottom - barHeight}
              width={barWidth}
              height={barHeight}
              rx={Math.min(5, barWidth / 2)}
              fill={reached ? "url(#water-bar-goal)" : "url(#water-bar-gradient)"}
              style={{ animationDelay: `${index * 32}ms` }}
            />
            <text
              x={x + barWidth / 2}
              y={height - 7}
              textAnchor="middle"
              className="stats-chart-label"
            >
              {entry.date.slice(8)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ActivityTrend({
  entries,
  copy
}: {
  entries: StatsDay[];
  copy: { doneSeries: string; firedSeries: string };
}) {
  const width = 320;
  const height = 140;
  const top = 12;
  const bottom = 16;
  const plotHeight = height - top - bottom;
  const max = Math.max(
    1,
    ...entries.map((entry) => Math.max(entry.stretch + entry.eyes, entry.fired))
  );
  const count = entries.length;
  const xAt = (index: number) => (count > 1 ? (index / (count - 1)) * width : width / 2);
  const yAt = (value: number) => height - bottom - (value / max) * plotHeight;
  const donePoints = entries
    .map((entry, index) => `${xAt(index).toFixed(1)},${yAt(entry.stretch + entry.eyes).toFixed(1)}`)
    .join(" ");
  const firedPoints = entries
    .map((entry, index) => `${xAt(index).toFixed(1)},${yAt(entry.fired).toFixed(1)}`)
    .join(" ");
  const area = `${xAt(0).toFixed(1)},${(height - bottom).toFixed(1)} ${donePoints} ${xAt(count - 1).toFixed(1)},${(height - bottom).toFixed(1)}`;

  return (
    <div className="stats-trend">
      <svg className="stats-chart" viewBox={`0 0 ${width} ${height}`} role="img">
        <defs>
          <linearGradient id="trend-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((part) => {
          const y = top + plotHeight * part;
          return (
            <line
              key={part}
              x1="0"
              x2={width}
              y1={y}
              y2={y}
              stroke="var(--border)"
              strokeOpacity="0.55"
              strokeWidth="0.7"
            />
          );
        })}
        {count > 1 && (
          <polygon points={area} fill="url(#trend-area)" className="stats-trend-area" />
        )}
        {count > 1 && (
          <polyline
            points={donePoints}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            className="stats-trend-line is-done"
          />
        )}
        {count > 1 && (
          <polyline
            points={firedPoints}
            fill="none"
            stroke="var(--water)"
            strokeWidth="1.6"
            strokeDasharray="3 4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stats-trend-line is-fired"
          />
        )}
        {entries.map((entry, index) => (
          <g key={entry.date}>
            {count <= 14 && (
              <circle
                cx={xAt(index)}
                cy={yAt(entry.stretch + entry.eyes)}
                r="2.4"
                fill="var(--accent)"
                className="stats-trend-point"
                style={{ animationDelay: `${180 + index * 25}ms` }}
              />
            )}
            {index % (count > 14 ? 5 : 1) === 0 && (
              <text
                x={xAt(index)}
                y={height - 2}
                textAnchor="middle"
                className="stats-chart-label"
              >
                {entry.date.slice(8)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <div className="stats-legend">
        <span>
          <i className="is-done" /> {copy.doneSeries}
        </span>
        <span>
          <i className="is-fired" /> {copy.firedSeries}
        </span>
      </div>
    </div>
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
  copy: { stretch: string; eyes: string; fired: string };
}) {
  const max = Math.max(stretch, eyes, fired, 1);
  return (
    <div className="stats-activity">
      {[
        { label: copy.stretch, value: stretch, className: "stretch" },
        { label: copy.eyes, value: eyes, className: "eyes" },
        { label: copy.fired, value: fired, className: "water" }
      ].map((item, index) => (
        <div className="stats-activity-row" key={item.label}>
          <span>{item.label}</span>
          <div className="stats-activity-track">
            <i
              className={`stats-activity-fill is-${item.className}`}
              style={{
                width: `${Math.max(3, (item.value / max) * 100)}%`,
                animationDelay: `${index * 70}ms`
              }}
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
  const now = new Date().getHours();
  return (
    <div className="stats-hourly">
      {values.map((value, hour) => (
        <div className={`stats-hour ${hour === now ? "is-now" : ""}`} key={hour}>
          <span
            style={{
              height: `${Math.max(2, (value / max) * 100)}%`,
              animationDelay: `${hour * 18}ms`
            }}
          />
          {hour % 6 === 0 && <small>{hour}</small>}
        </div>
      ))}
    </div>
  );
}

function bestDayWater(entries: StatsDay[]): number {
  return entries.reduce((best, entry) => Math.max(best, entry.waterMl), 0);
}

function bestDayDate(entries: StatsDay[]): string {
  const best = entries.reduce<StatsDay | null>(
    (current, entry) => (!current || entry.waterMl > current.waterMl ? entry : current),
    null
  );
  return best && best.waterMl > 0 ? best.date.slice(5) : "—";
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

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea fallback.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(area);
    return copied;
  } catch {
    return false;
  }
}
