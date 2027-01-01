import { useCallback, useEffect, useRef, useState } from "react";

import {
  installUpdate as installUpdateCommand,
  openExternalUrl
} from "../api";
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
  const [installing, setInstalling] = useState(false);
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

  const install = useCallback(async () => {
    if (!update || installing) {
      return;
    }
    if (!update.sha256) {
      setMessageTone("info");
      setMessage(translate(language, "update.manual"));
      void openExternalUrl(update.downloadUrl);
      setUpdate(null);
      return;
    }
    setInstalling(true);
    setMessageTone("info");
    setMessage(translate(language, "update.downloading"));
    try {
      await installUpdateCommand(update.downloadUrl, update.sha256, update.version);
      setMessageTone("success");
      setMessage(translate(language, "update.installStarted"));
      setUpdate(null);
    } catch {
      setMessageTone("error");
      setMessage(translate(language, "update.installFailed"));
    } finally {
      setInstalling(false);
    }
  }, [installing, language, update]);

  return {
    checking,
    installing,
    update,
    message,
    messageTone,
    check: () => void check(true),
    install,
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
