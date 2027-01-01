import { useI18n } from "../i18n";
import type { AvailableUpdate } from "../update";
import { DialogFrame } from "./DialogFrame";

interface UpdateDialogProps {
  update: AvailableUpdate;
  installing: boolean;
  onClose: () => void;
  onUpdate: () => void;
}

export function UpdateDialog({
  update,
  installing,
  onClose,
  onUpdate
}: UpdateDialogProps) {
  const { t } = useI18n();

  return (
    <DialogFrame
      title={t("update.title")}
      kicker={t("update.kicker")}
      onClose={onClose}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            className="button button-ghost"
            onClick={requestClose}
          >
            {t("update.postpone")}
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={installing}
            onClick={() => {
              onUpdate();
              requestClose();
            }}
          >
            {installing ? t("update.installing") : t("update.action")}
          </button>
        </>
      )}
    >
      <div className="update-versions">
        <span>v{update.currentVersion}</span>
        <span aria-hidden="true">→</span>
        <strong>v{update.version}</strong>
      </div>
      <div className="update-notes">{cleanReleaseNotes(update.notes)}</div>
    </DialogFrame>
  );
}

function cleanReleaseNotes(notes: string): string {
  return notes
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/`/g, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .trim();
}
