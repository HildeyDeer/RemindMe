import { useCallback, useEffect, useRef, useState } from "react";

import { checkForUpdate, type AvailableUpdate } from "../update";

export function useUpdateChecker(ready: boolean) {
  const [checking, setChecking] = useState(false);
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const autoChecked = useRef(false);

  const check = useCallback(async (manual: boolean) => {
    if (checking) {
      return;
    }

    setChecking(true);
    setMessage(null);
    try {
      const available = await checkForUpdate();
      setUpdate(available);
      if (!available && manual) {
        setMessage("Установлена последняя версия.");
      }
    } catch (reason) {
      if (manual) {
        setMessage(
          reason instanceof Error
            ? reason.message
            : "Не удалось проверить обновления."
        );
      }
    } finally {
      setChecking(false);
    }
  }, [checking]);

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
    check: () => void check(true),
    dismissUpdate: () => setUpdate(null),
    clearMessage: () => setMessage(null)
  };
}
