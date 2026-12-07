import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent
} from "react";
import { createPortal } from "react-dom";

import { ClockIcon } from "./Icons";

interface TimePickerProps {
  value: number;
  onChange: (minutes: number) => void;
  ariaLabel: string;
  id?: string;
  disabled?: boolean;
}

interface PopupPosition {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  above: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, index) => index);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const POPUP_WIDTH = 188;

function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours.toString().padStart(2, "0")}:${rest
    .toString()
    .padStart(2, "0")}`;
}

export function TimePicker({
  value,
  onChange,
  ariaLabel,
  id,
  disabled = false
}: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<PopupPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const hourRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const minuteRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hour = Math.floor(value / 60);
  const minute = value % 60;

  function openMenu() {
    if (!disabled) {
      setOpen(true);
    }
  }

  function closeMenu(focusTrigger = false) {
    setOpen(false);
    if (focusTrigger) {
      triggerRef.current?.focus();
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }

    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      const gap = 12;
      const desired = 228;
      const spaceBelow = window.innerHeight - rect.bottom - gap;
      const spaceAbove = rect.top - gap;
      const above = spaceBelow < desired && spaceAbove > spaceBelow;
      const left = Math.max(
        gap,
        Math.min(rect.left, window.innerWidth - POPUP_WIDTH - gap)
      );

      setPosition({
        left,
        ...(above
          ? { bottom: window.innerHeight - rect.top + 6 }
          : { top: rect.bottom + 6 }),
        maxHeight: Math.max(140, Math.min(desired, above ? spaceAbove : spaceBelow)),
        above
      });
    };

    update();
    const onScroll = () => update();
    window.addEventListener("resize", update);
    document.addEventListener("scroll", onScroll, true);

    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popupRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu();
    };

    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    hourRefs.current[hour]?.scrollIntoView({ block: "center" });
    minuteRefs.current[minute]?.scrollIntoView({ block: "center" });

    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, hour, minute]);

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (
      !open &&
      (event.key === "Enter" ||
        event.key === " " ||
        event.key === "ArrowDown")
    ) {
      event.preventDefault();
      openMenu();
    }
  }

  function chooseHour(nextHour: number) {
    onChange(nextHour * 60 + minute);
  }

  function chooseMinute(nextMinute: number) {
    onChange(hour * 60 + nextMinute);
    closeMenu(true);
  }

  return (
    <div className="time-picker">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`time-trigger ${open ? "is-open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={onTriggerKeyDown}
      >
        <span>{formatTime(value)}</span>
        <ClockIcon size={15} />
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={popupRef}
            className={`time-popup ${position.above ? "is-above" : ""}`}
            role="dialog"
            aria-label={ariaLabel}
            style={
              {
                left: position.left,
                width: POPUP_WIDTH,
                maxHeight: position.maxHeight,
                ...(position.top !== undefined ? { top: position.top } : {}),
                ...(position.bottom !== undefined
                  ? { bottom: position.bottom }
                  : {})
              } as CSSProperties
            }
          >
            <div className="time-column" role="group" aria-label="HH">
              <span className="time-column-label">HH</span>
              <div className="time-list">
                {HOURS.map((item) => (
                  <button
                    key={item}
                    ref={(node) => {
                      hourRefs.current[item] = node;
                    }}
                    type="button"
                    className={`time-option ${item === hour ? "is-selected" : ""}`}
                    aria-pressed={item === hour}
                    onClick={() => chooseHour(item)}
                  >
                    {item.toString().padStart(2, "0")}
                  </button>
                ))}
              </div>
            </div>
            <div className="time-column" role="group" aria-label="MM">
              <span className="time-column-label">MM</span>
              <div className="time-list">
                {MINUTES.map((item) => (
                  <button
                    key={item}
                    ref={(node) => {
                      minuteRefs.current[item] = node;
                    }}
                    type="button"
                    className={`time-option ${item === minute ? "is-selected" : ""}`}
                    aria-pressed={item === minute}
                    onClick={() => chooseMinute(item)}
                  >
                    {item.toString().padStart(2, "0")}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
