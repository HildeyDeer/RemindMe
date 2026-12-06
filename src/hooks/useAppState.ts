import { useCallback, useEffect, useRef, useState } from "react";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import {
  completeActivity as completeActivityCommand,
  getState,
  pauseAll as pauseAllCommand,
  resetTimer as resetTimerCommand,
  resumeAll as resumeAllCommand,
  setReminderPaused as setReminderPausedCommand,
  snooze as snoozeCommand,
  toErrorMessage,
  toggleReminder as toggleReminderCommand,
  updateSettings as updateSettingsCommand
} from "../api";
import type {
  AppState,
  RemainingSeconds,
  ReminderFired,
  ReminderKind,
  Settings,
  TimerTick
} from "../types";

const EMPTY_REMAINING: RemainingSeconds = {
  water: null,
  stretch: null,
  eyes: null
};

export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const [remaining, setRemaining] =
    useState<RemainingSeconds>(EMPTY_REMAINING);
  const [activityRemaining, setActivityRemaining] =
    useState<RemainingSeconds>(EMPTY_REMAINING);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fired, setFired] = useState<ReminderFired | null>(null);
  const revisionRef = useRef(0);

  const acceptState = useCallback((next: AppState) => {
    // Несколько таймеров могут сработать одновременно. События из разных
    // tokio-задач способны прийти не по порядку, поэтому старый снимок
    // не должен перетирать более новый.
    if (next.revision < revisionRef.current) {
      return;
    }

    revisionRef.current = next.revision;
    setState(next);
    setRemaining(remainingFromState(next));
    setActivityRemaining(activityRemainingFromState(next));
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await getState();
      acceptState(next);
    } catch (reason) {
      setError(toErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [acceptState]);

  useEffect(() => {
    let cancelled = false;
    let gotStateEvent = false;
    const unlisteners: UnlistenFn[] = [];

    async function setup() {
      try {
        const listeners = await Promise.all([
          listen<AppState>("state-updated", (event) => {
            if (cancelled) {
              return;
            }
            gotStateEvent = true;
            acceptState(event.payload);
          }),
          listen<ReminderFired>("reminder-fired", (event) => {
            if (!cancelled) {
              setFired(event.payload);
            }
          }),
          listen<TimerTick>("timer-tick", (event) => {
            if (!cancelled) {
              setRemaining(event.payload.remainingSeconds);
              setActivityRemaining(event.payload.activityRemainingSeconds);
            }
          })
        ]);

        if (cancelled) {
          for (const unlisten of listeners) {
            unlisten();
          }
          return;
        }

        unlisteners.push(...listeners);

        const initial = await getState();
        if (cancelled) {
          return;
        }
        if (!gotStateEvent) {
          acceptState(initial);
        }
      } catch (reason) {
        if (!cancelled) {
          setError(toErrorMessage(reason));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void setup();

    return () => {
      cancelled = true;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [acceptState]);

  useEffect(() => {
    if (!fired) {
      return;
    }

    // Только скрытое live-region сообщение для доступности.
    const timeout = window.setTimeout(() => setFired(null), 8_000);
    return () => window.clearTimeout(timeout);
  }, [fired]);

  const runAction = useCallback(
    async (action: () => Promise<AppState>): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        const next = await action();
        acceptState(next);
        return true;
      } catch (reason) {
        setError(toErrorMessage(reason));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [acceptState]
  );

  const pauseAll = useCallback(
    () => runAction(() => pauseAllCommand()),
    [runAction]
  );

  const resumeAll = useCallback(
    () => runAction(() => resumeAllCommand()),
    [runAction]
  );

  const setReminderPaused = useCallback(
    (kind: ReminderKind, paused: boolean) =>
      runAction(() => setReminderPausedCommand(kind, paused)),
    [runAction]
  );

  const completeActivity = useCallback(
    (kind: ReminderKind) =>
      runAction(() => completeActivityCommand(kind)),
    [runAction]
  );

  const snooze = useCallback(
    (kind: ReminderKind, minutes?: number) =>
      runAction(() => snoozeCommand(kind, minutes)),
    [runAction]
  );

  const resetTimer = useCallback(
    (kind: ReminderKind) => runAction(() => resetTimerCommand(kind)),
    [runAction]
  );

  const toggleReminder = useCallback(
    (kind: ReminderKind, enabled: boolean) =>
      runAction(() => toggleReminderCommand(kind, enabled)),
    [runAction]
  );

  const saveSettings = useCallback(
    (settings: Settings) => runAction(() => updateSettingsCommand(settings)),
    [runAction]
  );

  return {
    state,
    remaining,
    activityRemaining,
    loading,
    busy,
    error,
    fired,
    refresh,
    clearError: () => setError(null),
    clearFired: () => setFired(null),
    pauseAll,
    resumeAll,
    setReminderPaused,
    completeActivity,
    snooze,
    resetTimer,
    toggleReminder,
    saveSettings
  };
}

function remainingFromState(state: AppState): RemainingSeconds {
  const result: RemainingSeconds = {
    water: null,
    stretch: null,
    eyes: null
  };

  for (const reminder of state.reminders) {
    result[reminder.kind] = reminder.remainingSeconds;
  }

  return result;
}

function activityRemainingFromState(state: AppState): RemainingSeconds {
  const result: RemainingSeconds = {
    water: null,
    stretch: null,
    eyes: null
  };

  for (const reminder of state.reminders) {
    result[reminder.kind] = reminder.activity?.remainingSeconds ?? null;
  }

  return result;
}
