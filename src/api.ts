import { invoke } from "@tauri-apps/api/core";

import type {
  AppState,
  LicenseStatus,
  ReminderKind,
  Settings,
  Stats
} from "./types";

export function getState(): Promise<AppState> {
  return invoke<AppState>("get_state");
}

export function getSettings(): Promise<Settings> {
  return invoke<Settings>("get_settings");
}

export interface AndroidAction {
  action: "complete" | "snooze" | "toggle-pause" | "open" | string;
  kind?: ReminderKind;
  minutes?: number;
}

export function takeAndroidAction(): Promise<AndroidAction | null> {
  return invoke<AndroidAction | null>("take_android_action");
}

export function minimizeMainWindow(): Promise<void> {
  return invoke<void>("minimize_main_window");
}

export function hideMainWindow(): Promise<void> {
  return invoke<void>("hide_main_window");
}

export function openExternalUrl(url: string): Promise<void> {
  return invoke<void>("open_external_url", { url });
}

export function updateSettings(settings: Settings): Promise<AppState> {
  return invoke<AppState>("update_settings", { settings });
}

export function pauseAll(): Promise<AppState> {
  return invoke<AppState>("pause_all");
}

export function resumeAll(): Promise<AppState> {
  return invoke<AppState>("resume_all");
}

export function setReminderPaused(
  kind: ReminderKind,
  paused: boolean
): Promise<AppState> {
  return invoke<AppState>("set_reminder_paused", { kind, paused });
}

export function completeActivity(kind: ReminderKind): Promise<AppState> {
  return invoke<AppState>("complete_activity", { kind });
}

export function snooze(
  kind: ReminderKind,
  minutes?: number
): Promise<AppState> {
  return invoke<AppState>("snooze", {
    kind,
    minutes: minutes ?? null
  });
}

export function resetTimer(kind: ReminderKind): Promise<AppState> {
  return invoke<AppState>("reset_timer", { kind });
}

export function toggleReminder(
  kind: ReminderKind,
  enabled: boolean
): Promise<AppState> {
  return invoke<AppState>("toggle_reminder", { kind, enabled });
}

export function toErrorMessage(error: unknown): string {
  if (typeof error === "string" && error.trim().length > 0) {
    return error;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error
  ) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim().length > 0) {
      return message;
    }
  }
  return "Не удалось выполнить действие";
}

export function getLicenseStatus(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("get_license_status");
}

export function activateLicense(key: string): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("activate_license", { key });
}

export function deactivateLicense(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("deactivate_license");
}

export function getStats(days = 7): Promise<Stats> {
  return invoke<Stats>("get_stats", { days });
}

export function getAndroidPermissions(): Promise<import("./types").AndroidPermissions> {
  return invoke("get_android_permissions");
}

export function openAndroidSettings(
  target: "notifications" | "battery" | "exact-alarms"
): Promise<void> {
  return invoke("open_android_settings", { target });
}

export function exportStatsJson(): Promise<string> {
  return invoke<string>("export_stats_json");
}

export function exportStatsFile(path: string): Promise<void> {
  return invoke<void>("export_stats_file", { path });
}

export function importStatsJson(json: string): Promise<void> {
  return invoke<void>("import_stats_json", { json });
}

export function importStatsFile(path: string): Promise<void> {
  return invoke<void>("import_stats_file", { path });
}

export function installUpdate(
  url: string,
  sha256: string,
  version: string
): Promise<void> {
  return invoke<void>("install_update", { url, sha256, version });
}
