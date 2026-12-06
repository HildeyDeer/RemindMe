import { useEffect, useRef, useState } from "react";

import type { ReminderStatus } from "../types";
import { CheckIcon, CloseIcon, WaterIcon } from "./Icons";

interface TutorialProps {
  onClose: () => void;
  onDisable: () => void;
}

interface StatusStep {
  status: ReminderStatus;
  title: string;
  text: string;
}

const STEPS: StatusStep[] = [
  {
    status: "active",
    title: "Зелёная обводка",
    text: "Таймер активен. Он идёт по расписанию и скоро напомнит о себе. Во время практики зелёная дуга уменьшается вместе с оставшимся временем."
  },
  {
    status: "paused",
    title: "Серая обводка",
    text: "Таймер на паузе. Оставшееся время сохранено: кнопка продолжения запустит его с того же места."
  },
  {
    status: "snoozed",
    title: "Янтарная обводка",
    text: "Напоминание отложено на выбранное время. Основной интервал при этом не меняется."
  },
  {
    status: "disabled",
    title: "Приглушённая обводка",
    text: "Напоминание выключено и не сработает. Включите его переключателем справа."
  }
];

export function Tutorial({ onClose, onDisable }: TutorialProps) {
  const [step, setStep] = useState(0);
  const [closing, setClosing] = useState(false);
  const closedRef = useRef(false);
  const closeTimer = useRef<number | null>(null);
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

  function next() {
    if (isLast) {
      beginClose();
    } else {
      setStep((currentStep) => Math.min(STEPS.length - 1, currentStep + 1));
    }
  }

  function disableAndClose() {
    onDisable();
    beginClose();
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
            Статусы · {step + 1} из {STEPS.length}
          </span>
          <button
            type="button"
            className="icon-action"
            onClick={() => beginClose()}
            aria-label="Закрыть обучение"
          >
            <CloseIcon size={17} />
          </button>
        </header>

        <div className="tutorial-body" key={step}>
          <span
            className={`tutorial-status-icon status-${current.status}`}
            aria-hidden="true"
          >
            <WaterIcon size={23} />
          </span>
          <h2 id="tutorial-title">{current.title}</h2>
          <p>{current.text}</p>
        </div>

        <div className="tutorial-progress" aria-hidden="true">
          {STEPS.map((item, index) => (
            <button
              key={item.status}
              type="button"
              className={`tutorial-dot ${index === step ? "is-active" : ""}`}
              onClick={() => setStep(index)}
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
            Больше не показывать
          </button>
          <div className="tutorial-nav">
            <button
              type="button"
              className="button button-ghost"
              onClick={() =>
                setStep((currentStep) => Math.max(0, currentStep - 1))
              }
              disabled={step === 0}
            >
              Назад
            </button>
            <button type="button" className="button button-primary" onClick={next}>
              {isLast ? (
                <>
                  <CheckIcon size={15} />
                  Готово
                </>
              ) : (
                "Далее"
              )}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
