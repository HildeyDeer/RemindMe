import type { AvailableUpdate } from "../update";
import { DialogFrame } from "./DialogFrame";

interface UpdateDialogProps {
  update: AvailableUpdate;
  onClose: () => void;
  onUpdate: () => void;
}

export function UpdateDialog({ update, onClose, onUpdate }: UpdateDialogProps) {
  return (
    <DialogFrame
      title="Доступно обновление"
      kicker="Обновление приложения"
      onClose={onClose}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            className="button button-ghost"
            onClick={requestClose}
          >
            Отложить
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => {
              onUpdate();
              requestClose();
            }}
          >
            Обновить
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
