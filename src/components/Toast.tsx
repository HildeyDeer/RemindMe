import { useEffect, useRef, useState } from "react";

import { useI18n } from "../i18n";
import type { ToastTone } from "../hooks/useUpdateChecker";
import { CloseIcon } from "./Icons";

interface ToastProps {
  message: string | null;
  tone: ToastTone;
  onClose: () => void;
}

const CLOSE_MS = 180;

export function Toast({ message, tone, onClose }: ToastProps) {
  const { t } = useI18n();
  const [display, setDisplay] = useState<string | null>(message);
  const [closing, setClosing] = useState(false);
  const hideTimer = useRef<number | null>(null);

  function clearHideTimer() {
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }

  function hide(after?: () => void) {
    if (!display || hideTimer.current !== null) {
      after?.();
      return;
    }
    setClosing(true);
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = null;
      setDisplay(null);
      setClosing(false);
      after?.();
    }, CLOSE_MS);
  }

  useEffect(() => {
    if (message) {
      clearHideTimer();
      setDisplay(message);
      setClosing(false);
    } else {
      hide();
    }
    // hide/clear helpers intentionally use the latest timer ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message]);

  useEffect(() => clearHideTimer, []);

  if (!display) {
    return null;
  }

  return (
    <div
      className={`toast toast-${tone} ${closing ? "is-closing" : ""}`}
      role="status"
      aria-live="polite"
    >
      <span>{display}</span>
      <button
        type="button"
        className="toast-close"
        onClick={() => hide(onClose)}
        aria-label={t("update.closeToast")}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
