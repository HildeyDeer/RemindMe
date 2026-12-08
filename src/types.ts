export const REMINDER_KINDS = ["water", "stretch", "eyes"] as const;

export type ReminderKind = (typeof REMINDER_KINDS)[number];

export type ReminderStatus = "active" | "snoozed" | "paused" | "disabled";

export type PauseReason = "global" | "individual";

export type ColorTheme = "graphite" | "forest" | "plum";

export type WorkdayStartMode = "appStart" | "fixed";

export type Language = "ru" | "en";

export interface ReminderConfig {
  enabled: boolean;
  intervalMinutes: number;
}

export interface Settings {
  water: ReminderConfig;
  stretch: ReminderConfig;
  eyes: ReminderConfig;
  pausedAll: boolean;
  alwaysOnTop: boolean;
  showNativeNotifications: boolean;
  showWindowOnReminder: boolean;
  soundEnabled: boolean;
  colorTheme: ColorTheme;
  language: Language;
  showTutorialOnStart: boolean;
  snoozeMinutes: number;
  bottleVolumeMl: number;
  workdayStartMode: WorkdayStartMode;
  workdayStartMinutes: number;
  workdayEndMinutes: number;
  dailyWaterLimitMl: number | null;
  startMinimized: boolean;
}

export interface ReminderActivity {
  durationSeconds: number;
  remainingSeconds: number;
  endsAtMs: number;
  instruction: string;
}

export interface ReminderState {
  kind: ReminderKind;
  label: string;
  enabled: boolean;
  intervalMinutes: number;
  status: ReminderStatus;
  pauseReason: PauseReason | null;
  nextDueAt: number | null;
  snoozedUntil: number | null;
  remainingSeconds: number | null;
  lastFiredAt: number | null;
  activity: ReminderActivity | null;
}

export interface WaterPlan {
  bottleVolumeMl: number;
  targetMl: number;
  portionMl: number;
  consumedMl: number;
  remainingMl: number;
  bottleRemainingMl: number;
  portionsDone: number;
  portionsTotal: number;
  nextDueAt: number;
  intervalMinutes: number;
  workdayStartAt: number;
  workdayEndAt: number;
  estimatedFinishAt: number;
  finishesToday: boolean;
  finished: boolean;
  refillDue: boolean;
}

export interface AppState {
  settings: Settings;
  reminders: ReminderState[];
  waterPlan: WaterPlan;
  serverTime: number;
  revision: number;
}

export interface ReminderFired {
  kind: ReminderKind;
  firedAt: number;
  message: string;
}

export interface RemainingSeconds {
  water: number | null;
  stretch: number | null;
  eyes: number | null;
}

export interface TimerTick {
  serverTime: number;
  remainingSeconds: RemainingSeconds;
  activityRemainingSeconds: RemainingSeconds;
}

export interface LicenseStatus {
  active: boolean;
  plan: string | null;
  id: string | null;
  issued: string | null;
  expires: number | null;
  message: string | null;
}

export interface StatsDay {
  date: string;
  waterMl: number;
  goalMl: number;
  portions: number;
  stretch: number;
  eyes: number;
  fired: number;
}

export interface Stats {
  pro: boolean;
  days: number;
  entries: StatsDay[];
  totalWaterMl: number;
  averageWaterMl: number;
  goalDays: number;
  streak: number;
  totalStretch: number;
  totalEyes: number;
  totalFired: number;
  todayWaterMl: number;
  todayGoalMl: number;
  todayPortions: number;
  hourly: number[];
}

export interface AndroidPermissions {
  notificationsEnabled: boolean;
  batteryOptimized: boolean;
  exactAlarms: boolean;
}
