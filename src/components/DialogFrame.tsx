import {
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";

import { useI18n } from "../i18n";
import { CloseIcon } from "./Icons";
import { ScrollRegion } from "./ScrollRegion";

interface DialogFrameProps {
  title: string;
  kicker?: string;
  onClose: () => void;
  children: ReactNode;
  footer: (requestClose: () => void) => ReactNode;
}

export function DialogFrame({
  title,
  kicker,
  onClose,
  children,
  footer
}: DialogFrameProps) {
  const { t } = useI18n();
  const [closing, setClosing] = useState(false);
  const closedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        beginClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(
    () => () => {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
      }
    },
    []
  );

  function beginClose() {
    if (closedRef.current) {
      return;
    }
    closedRef.current = true;
    setClosing(true);
    closeTimer.current = window.setTimeout(onClose, 180);
  }

  return (
    <div
      className={`modal-backdrop ${closing ? "is-closing" : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          beginClose();
        }
      }}
    >
      <section
        className={`dialog-panel ${closing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <header className="dialog-header">
          <div>
            {kicker && <p className="dialog-kicker">{kicker}</p>}
            <h2 id="dialog-title">{title}</h2>
          </div>
          <button
            type="button"
            className="icon-action"
            onClick={beginClose}
            aria-label={t("dialog.close")}
          >
            <CloseIcon size={17} />
          </button>
        </header>
        <ScrollRegion className="dialog-body">{children}</ScrollRegion>
        <footer className="dialog-actions">{footer(beginClose)}</footer>
      </section>
    </div>
  );
}
