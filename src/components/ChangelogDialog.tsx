import { CHANGELOG } from "../changelog";
import { useI18n } from "../i18n";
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
  const { t, language } = useI18n();

  return (
    <DialogFrame
      title="RemindMe"
      kicker={t("changelog.kicker", { version: APP_VERSION })}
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
            {checking ? t("app.checkingUpdates") : t("changelog.check")}
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={requestClose}
          >
            {t("changelog.close")}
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
              {entry.changes[language].map((change) => (
                <li key={change}>{change}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </DialogFrame>
  );
}
