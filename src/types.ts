export const REMINDER_KINDS = ["water", "stretch", "eyes"] as const;

export type ReminderKind = (typeof REMINDER_KINDS)[number];

export type ReminderStatus = "active" | "snoozed" | "paused" | "disabled";

export type PauseReason = "global" | "individual";

export type ColorTheme = "graphite" | "forest" | "plum";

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
  showTutorialOnStart: boolean;
  snoozeMinutes: number;
  bottleVolumeMl: number;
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

export interface AppState {
  settings: Settings;
  reminders: ReminderState[];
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
