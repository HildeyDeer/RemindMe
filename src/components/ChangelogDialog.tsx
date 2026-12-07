import { CHANGELOG } from "../changelog";
import { APP_VERSION } from "../version";
import { DialogFrame } from "./DialogFrame";

interface ChangelogDialogProps {
  onClose: () => void;
  onCheckUpdates: () => void;
  checking: boolean;
}

export function ChangelogDialog({
  onClose,
  onCheckUpdates,
  checking
}: ChangelogDialogProps) {
  return (
    <DialogFrame
      title="RemindMe"
      kicker={`Версия ${APP_VERSION}`}
      onClose={onClose}
      footer={(requestClose) => (
        <>
          <button
            type="button"
            className="button button-ghost"
            disabled={checking}
            onClick={() => {
              requestClose();
              onCheckUpdates();
            }}
          >
            {checking ? "Проверяю…" : "Проверить обновления"}
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={requestClose}
          >
            Закрыть
          </button>
        </>
      )}
    >
      <div className="changelog">
        {CHANGELOG.map((entry) => (
          <section className="changelog-entry" key={entry.version}>
            <header>
              <strong>v{entry.version}</strong>
              <span>{entry.date}</span>
            </header>
            <ul>
              {entry.changes.map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </DialogFrame>
  );
}
