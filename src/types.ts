export const REMINDER_KINDS = ["water", "stretch", "eyes"] as const;

export type ReminderKind = (typeof REMINDER_KINDS)[number];

export type ReminderStatus = "active" | "snoozed" | "paused" | "disabled";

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
  snoozeMinutes: number;
  startMinimized: boolean;
}

export interface ReminderState {
  kind: ReminderKind;
  label: string;
  enabled: boolean;
  intervalMinutes: number;
  status: ReminderStatus;
  nextDueAt: number | null;
  snoozedUntil: number | null;
  remainingSeconds: number | null;
  lastFiredAt: number | null;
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
}
