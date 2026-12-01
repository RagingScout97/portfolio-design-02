"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { BOOT_DURATION_MS, BOOT_LOG, shouldSkipBoot } from "@/features/boot/bootConfig";
import { cn } from "@/lib/cn";

type BootPhase = "pending" | "booting" | "cutting" | "done";

/**
 * Loading sequence: a counter races to 100 while an assembly log streams,
 * then the overlay wipes up and the page assembles underneath.
 * Counter/log are written to the DOM directly — no per-frame React state.
 * Bypass: ?skipBoot=1 | prefers-reduced-motion
 */
export function BootSequence({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<BootPhase>("pending");
  const countRef = useRef<HTMLSpanElement>(null);
  const logRef = useRef<HTMLOListElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const timers: number[] = [];

    raf = requestAnimationFrame(() => {
      if (shouldSkipBoot()) {
        setPhase("done");
        return;
      }
      setPhase("booting");
      const start = performance.now();
      let shown = 0;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / (BOOT_DURATION_MS - 250));
        const eased = 1 - (1 - p) ** 2.2;
        const n = Math.round(eased * 100);
        if (countRef.current) countRef.current.textContent = String(n).padStart(3, "0");
        if (barRef.current) barRef.current.style.transform = `scaleX(${eased})`;
        const want = Math.min(BOOT_LOG.length, Math.floor(eased * BOOT_LOG.length + 0.5));
        while (shown < want && logRef.current) {
          const li = document.createElement("li");
          li.textContent = BOOT_LOG[shown++];
          logRef.current.appendChild(li);
        }
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      timers.push(window.setTimeout(() => setPhase("cutting"), BOOT_DURATION_MS - 250));
      timers.push(window.setTimeout(() => setPhase("done"), BOOT_DURATION_MS + 200));
    });

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const showOverlay = phase === "booting" || phase === "cutting";

  return (
    <>
      {showOverlay ? (
        <div
          className={cn("boot", phase === "cutting" && "boot--cut")}
          role="status"
          aria-live="polite"
          aria-label="Loading"
        >
          <ol ref={logRef} className="boot__log" aria-hidden />
          <div className="boot__meter" aria-hidden>
            <span ref={countRef} className="boot__count">
              000
            </span>
            <span className="boot__bar">
              <span ref={barRef} className="boot__bar-fill" />
            </span>
          </div>
        </div>
      ) : null}

      {phase === "cutting" || phase === "done" ? <div className="animate-hero-enter">{children}</div> : null}
    </>
  );
}
