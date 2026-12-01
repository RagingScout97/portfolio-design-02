"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { SystemLabel } from "@/components/system/SystemLabel";
import { navigation } from "@/data/navigation";
import { useSectionState } from "@/features/system/SectionProvider";
import { cn } from "@/lib/cn";

/**
 * SYSTEM INDEX — OS-style module navigator.
 * Available modules navigate; locked modules are non-interactive.
 */
export function SystemNavigator() {
  const { activeId, navigateTo } = useSectionState();
  const [open, setOpen] = useState(false);
  const [eventLabel, setEventLabel] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const close = useCallback(() => {
    setOpen(false);
    setEventLabel(null);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  const openIndex = useCallback(() => {
    setEventLabel("INDEX.OPEN");
    setOpen(true);
    window.setTimeout(() => setEventLabel(null), 420);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    // Focus first focusable control in the panel
    const frame = window.requestAnimationFrame(() => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        "button:not([disabled]), [href]",
      );
      first?.focus();
    });

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(frame);
    };
  }, [close, open]);

  const onSelect = (id: string, available: boolean) => {
    if (!available) {
      return;
    }
    close();
    // Allow close paint before scroll
    window.requestAnimationFrame(() => {
      navigateTo(id);
    });
  };

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab" || !panelRef.current) {
      return;
    }

    const focusables = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => !el.hasAttribute("disabled"));

    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement as HTMLElement | null;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="system-nav-trigger"
        aria-expanded={open}
        aria-controls={open ? "system-index" : undefined}
        aria-haspopup="dialog"
        onClick={() => (open ? close() : openIndex())}
      >
        <SystemLabel tone={open ? "signal" : "muted"}>INDEX</SystemLabel>
      </button>

      {open ? (
        <div
          className="system-index"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          id="system-index"
        >
          <button
            type="button"
            className="system-index__backdrop"
            aria-label="Close system index"
            onClick={close}
          />

          <div
            ref={panelRef}
            className="system-index__panel page-grid"
            onKeyDown={onPanelKeyDown}
          >
            <header className="system-index__header">
              <div>
                <SystemLabel tone="signal" id={titleId}>
                  SYSTEM INDEX
                </SystemLabel>
                <p className="type-micro mt-2 text-foreground-dim">
                  MODULE DIRECTORY // R97
                </p>
              </div>
              <div className="system-index__header-meta">
                {eventLabel ? (
                  <SystemLabel tone="signal">{eventLabel}</SystemLabel>
                ) : (
                  <SystemLabel tone="dim">INDEX.READY</SystemLabel>
                )}
                <button
                  type="button"
                  className="system-index__close"
                  onClick={close}
                >
                  <SystemLabel tone="muted">ESC / CLOSE</SystemLabel>
                </button>
              </div>
            </header>

            <div className="system-index__rule" aria-hidden />

            <ul className="system-index__list">
              {navigation.map((item) => {
                const isActive = item.id === activeId && item.available;
                const locked = !item.available;

                return (
                  <li key={item.id} className="system-index__item">
                    {locked ? (
                      <div
                        className={cn(
                          "system-index__row system-index__row--locked",
                        )}
                        aria-disabled="true"
                      >
                        <span className="system-index__code" aria-hidden>
                          {item.code}
                        </span>
                        <span className="system-index__label">{item.label}</span>
                        <span className="system-index__state">[LOCKED]</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={cn(
                          "system-index__row",
                          isActive && "system-index__row--active",
                        )}
                        onClick={() => onSelect(item.id, true)}
                      >
                        <span className="system-index__code" aria-hidden>
                          {item.code}
                        </span>
                        <span className="system-index__label">{item.label}</span>
                        <span className="system-index__state">
                          {isActive ? "STATE / ACTIVE" : "ONLINE"}
                        </span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>

            <footer className="system-index__footer">
              <SystemLabel tone="dim">
                AVAILABLE{" "}
                {String(navigation.filter((item) => item.available).length).padStart(
                  2,
                  "0",
                )}{" "}
                / {String(navigation.length).padStart(2, "0")}
              </SystemLabel>
              <SystemLabel tone="dim">LOCKED MODULES NON-ROUTABLE</SystemLabel>
            </footer>
          </div>
        </div>
      ) : null}
    </>
  );
}
