import { useCallback, useEffect, useRef, useState } from "react";

import { translate } from "../i18n";
import type { Language } from "../types";
import {
  checkForUpdate,
  UpdateCheckError,
  type AvailableUpdate
} from "../update";

export type ToastTone = "info" | "error" | "success";

export function useUpdateChecker(ready: boolean, language: Language) {
  const [checking, setChecking] = useState(false);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<ToastTone>("info");
  const autoChecked = useRef(false);

  const check = useCallback(
    async (manual: boolean) => {
      if (checking) {
        return;
      }

      setChecking(true);
      setMessage(null);
      try {
        const available = await checkForUpdate();
        setUpdate(available);
        if (!available && manual) {
          setMessageTone("success");
          setMessage(translate(language, "update.upToDate"));
        }
      } catch (reason) {
        if (manual) {
          setMessageTone("error");
          setMessage(describeError(reason, language));
        }
      } finally {
        setChecking(false);
      }
    },
    [checking, language]
  );

  useEffect(() => {
    if (!ready || autoChecked.current) {
      return;
    }

    autoChecked.current = true;
    void check(false);
  }, [check, ready]);

  useEffect(() => {
    if (!message) {
      return;
    }
    const timeout = window.setTimeout(() => setMessage(null), 5_000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  return {
    checking,
    update,
    message,
    messageTone,
    check: () => void check(true),
    dismissUpdate: () => setUpdate(null),
    clearMessage: () => setMessage(null)
  };
}

function describeError(reason: unknown, language: Language): string {
  if (reason instanceof UpdateCheckError) {
    return reason.code === "rateLimited"
      ? translate(language, "update.rateLimited")
      : translate(language, "update.httpError", {
          status: reason.status ?? "?"
        });
  }
  return translate(language, "update.checkFailed");
}
