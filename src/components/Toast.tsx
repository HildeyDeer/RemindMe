import { useI18n } from "../i18n";
import type { ToastTone } from "../hooks/useUpdateChecker";
import { CloseIcon } from "./Icons";

interface ToastProps {
  message: string | null;
  tone: ToastTone;
  onClose: () => void;
}

export function Toast({ message, tone, onClose }: ToastProps) {
  const { t } = useI18n();

  if (!message) {
    return null;
  }

  return (
    <div className={`toast toast-${tone}`} role="status" aria-live="polite">
      <span>{message}</span>
      <button
        type="button"
        className="toast-close"
        onClick={onClose}
        aria-label={t("update.closeToast")}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
