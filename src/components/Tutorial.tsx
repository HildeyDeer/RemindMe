import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from "react";

import { useI18n, type TranslationKey } from "../i18n";
import {
  BottleIcon,
  CheckIcon,
  ClockIcon,
  CloseIcon,
  EyeIcon,
  InfoIcon,
  SettingsIcon,
  StatsIcon,
  StretchIcon,
  WaterIcon
} from "./Icons";

interface TutorialProps {
  onClose: () => void;
  onDisable: () => void;
}

type TutorialVisual =
  | "overview"
  | "water"
  | "statuses"
  | "practice"
  | "settings"
  | "stats";

interface TutorialStep {
  id: string;
  visual: TutorialVisual;
  title: TranslationKey;
  text: TranslationKey;
}

const STEPS: TutorialStep[] = [
  {
    id: "overview",
    visual: "overview",
    title: "tutorial.page1.title",
    text: "tutorial.page1.text"
  },
  {
    id: "water",
    visual: "water",
    title: "tutorial.page2.title",
    text: "tutorial.page2.text"
  },
  {
    id: "statuses",
    visual: "statuses",
    title: "tutorial.page3.title",
    text: "tutorial.page3.text"
  },
  {
    id: "practice",
    visual: "practice",
    title: "tutorial.page4.title",
    text: "tutorial.page4.text"
  },
  {
    id: "settings",
    visual: "settings",
    title: "tutorial.page5.title",
    text: "tutorial.page5.text"
  },
  {
    id: "stats",
    visual: "stats",
    title: "tutorial.page6.title",
    text: "tutorial.page6.text"
  }
];

const STATUS_STEPS: Array<{
  status: "active" | "paused" | "snoozed" | "disabled";
  key: TranslationKey;
}> = [
  { status: "active", key: "status.active" },
  { status: "paused", key: "status.paused" },
  { status: "snoozed", key: "status.snoozed" },
  { status: "disabled", key: "status.disabled" }
];

export function Tutorial({ onClose, onDisable }: TutorialProps) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [closing, setClosing] = useState(false);
  const closedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);
  const dragStart = useRef<number | null>(null);
  const current = STEPS[step] ?? STEPS[0]!;
  const isLast = step === STEPS.length - 1;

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

  function beginClose(after?: () => void) {
    if (closedRef.current) {
      return;
    }

    closedRef.current = true;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      if (after) {
        after();
      } else {
        onClose();
      }
    }, 170);
  }

  function goTo(nextStep: number) {
    if (nextStep === step) {
      return;
    }
    setDirection(nextStep > step ? 1 : -1);
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
  }

  function next() {
    if (isLast) {
      beginClose();
    } else {
      goTo(step + 1);
    }
  }

  function previous() {
    goTo(step - 1);
  }

  function disableAndClose() {
    onDisable();
    beginClose();
  }

  function onPointerDown(event: ReactPointerEvent) {
    dragStart.current = event.clientX;
  }

  function onPointerUp(event: ReactPointerEvent) {
    if (dragStart.current === null) {
      return;
    }
    const delta = event.clientX - dragStart.current;
    dragStart.current = null;
    if (Math.abs(delta) < 42) {
      return;
    }
    if (delta < 0 && !isLast) {
      next();
    } else if (delta > 0 && step > 0) {
      previous();
    }
  }

  function onPointerCancel() {
    dragStart.current = null;
  }

  return (
    <div
      className={`tutorial-backdrop ${closing ? "is-closing" : ""}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          beginClose();
        }
      }}
    >
      <section
        className={`tutorial-panel ${closing ? "is-closing" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-title"
      >
        <header className="tutorial-header">
          <span className="tutorial-kicker">
            {t("tutorial.kicker", {
              page: step + 1,
              total: STEPS.length
            })}
          </span>
          <button
            type="button"
            className="icon-action"
            onClick={() => beginClose()}
            aria-label={t("tutorial.close")}
          >
            <CloseIcon size={17} />
          </button>
        </header>

        <div
          className={`tutorial-slide-frame ${direction === 1 ? "is-next" : "is-prev"}`}
          key={`${current.id}-${direction}`}
        >
          <div
            className={`tutorial-body ${direction === 1 ? "is-next" : "is-prev"}`}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          >
            <TutorialVisual visual={current.visual} />
            <h2 id="tutorial-title">{t(current.title)}</h2>
            <p>{t(current.text)}</p>
          </div>
        </div>

        <div className="tutorial-progress" aria-hidden="true">
          {STEPS.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`tutorial-dot ${index === step ? "is-active" : ""}`}
              onClick={() => goTo(index)}
              tabIndex={-1}
            />
          ))}
        </div>

        <footer className="tutorial-actions">
          <button
            type="button"
            className="tutorial-optout"
            onClick={disableAndClose}
          >
            {t("tutorial.optout")}
          </button>
          <div className="tutorial-nav">
            <button
              type="button"
              className="button button-ghost"
              onClick={previous}
              disabled={step === 0}
            >
              {t("common.back")}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={next}
            >
              {isLast ? (
                <>
                  <CheckIcon size={15} />
                  {t("common.done")}
                </>
              ) : (
                t("common.next")
              )}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function TutorialVisual({ visual }: { visual: TutorialVisual }) {
  const { t } = useI18n();

  if (visual === "overview") {
    return (
      <div className="tutorial-visual tutorial-overview">
        <span className="tutorial-chip kind-water">
          <WaterIcon size={18} />
          {t("reminder.water")}
        </span>
        <span className="tutorial-chip kind-stretch">
          <StretchIcon size={18} />
          {t("reminder.stretch")}
        </span>
        <span className="tutorial-chip kind-eyes">
          <EyeIcon size={18} />
          {t("reminder.eyes")}
        </span>
      </div>
    );
  }

  if (visual === "water") {
    return (
      <div className="tutorial-visual tutorial-water">
        <span className="tutorial-water-icon">
          <BottleIcon size={22} />
        </span>
        <div className="tutorial-workday">
          <span>
            {t("settings.start")} <strong>10:00</strong>
          </span>
          <span className="tutorial-workday-line" aria-hidden="true" />
          <span>
            {t("settings.end")} <strong>18:00</strong>
          </span>
        </div>
        <span className="tutorial-pill">{t("settings.noLimit")}</span>
      </div>
    );
  }

  if (visual === "statuses") {
    return (
      <div className="tutorial-visual tutorial-statuses">
        {STATUS_STEPS.map((item) => (
          <span
            key={item.status}
            className={`tutorial-status-chip status-${item.status}`}
          >
            <span className="tutorial-status-dot" aria-hidden="true" />
            {t(item.key)}
          </span>
        ))}
      </div>
    );
  }

  if (visual === "practice") {
    return (
      <div className="tutorial-visual tutorial-practice">
        <span className="tutorial-practice-ring" aria-hidden="true">
          <WaterIcon size={21} />
        </span>
        <span className="tutorial-practice-check">
          <CheckIcon size={15} />
        </span>
        <span className="tutorial-pill">{t("status.practice")}</span>
      </div>
    );
  }

  if (visual === "settings") {
    return (
      <div className="tutorial-visual tutorial-settings">
        <span className="tutorial-setting-chip">
          <SettingsIcon size={16} />
          {t("settings.theme")}
        </span>
        <span className="tutorial-setting-chip tutorial-language-chip">
          RU <span aria-hidden="true">/</span> EN
        </span>
        <span className="tutorial-setting-chip">
          <InfoIcon size={16} />
          {t("app.checkUpdates")}
        </span>
        <span className="tutorial-setting-chip">
          <ClockIcon size={16} />
          {t("settings.tutorial")}
        </span>
      </div>
    );
  }

  return (
    <div className="tutorial-visual tutorial-stats">
      <div className="tutorial-stats-bars" aria-hidden="true">
        <span style={{ height: "35%" }} />
        <span style={{ height: "62%" }} />
        <span style={{ height: "48%" }} />
        <span style={{ height: "82%" }} />
        <span style={{ height: "70%" }} />
        <span style={{ height: "95%" }} />
        <span style={{ height: "58%" }} />
      </div>
      <span className="tutorial-setting-chip">
        <StatsIcon size={16} />
        {t("app.stats")} · Pro
      </span>
    </div>
  );
}
