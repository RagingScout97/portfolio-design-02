"use client";

import { useEffect, useState, type ReactNode } from "react";

import { SystemLabel } from "@/components/system/SystemLabel";
import {
  BOOT_BEATS,
  markBootSeen,
  shouldSkipBoot,
} from "@/features/boot/bootConfig";
import { cn } from "@/lib/cn";

type BootPhase = "pending" | "booting" | "cutting" | "done";

type BootSequenceProps = {
  children: ReactNode;
};

/**
 * Short machine handshake. Not a terminal typing effect.
 * Bypass: ?skipBoot=1 | session seen | prefers-reduced-motion
 */
export function BootSequence({ children }: BootSequenceProps) {
  const [phase, setPhase] = useState<BootPhase>("pending");
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];

    const frame = window.requestAnimationFrame(() => {
      if (cancelled) {
        return;
      }

      if (shouldSkipBoot()) {
        setPhase("done");
        return;
      }

      setPhase("booting");
      timers.push(window.setTimeout(() => setBeat(1), BOOT_BEATS.init));
      timers.push(window.setTimeout(() => setBeat(2), BOOT_BEATS.identity));
      timers.push(window.setTimeout(() => setBeat(3), BOOT_BEATS.systems));
      timers.push(
        window.setTimeout(() => setPhase("cutting"), BOOT_BEATS.cut),
      );
      timers.push(
        window.setTimeout(() => {
          markBootSeen();
          setPhase("done");
        }, BOOT_BEATS.done),
      );
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const showOverlay = phase === "booting" || phase === "cutting";
  const heroReady = phase === "done";

  return (
    <>
      {showOverlay ? (
        <div
          className={cn(
            "fixed inset-0 z-50 flex flex-col justify-center bg-background px-[var(--gutter)]",
            phase === "cutting" && "boot-cut",
          )}
          role="status"
          aria-live="polite"
          aria-label="Initializing interface"
        >
          <div className="page-grid w-full max-w-[var(--content-max)]">
            <SystemLabel tone="signal">R97</SystemLabel>

            <div className="mt-10 flex max-w-md flex-col gap-3 font-mono">
              <BootLine visible={beat >= 1} label="INITIALIZING INTERFACE" />
              <BootLine
                visible={beat >= 2}
                label="IDENTITY"
                value="VERIFIED"
              />
              <BootLine visible={beat >= 3} label="SYSTEMS" value="ONLINE" />
            </div>
          </div>
        </div>
      ) : null}

      {heroReady ? (
        <div className="animate-hero-enter">{children}</div>
      ) : null}
    </>
  );
}

function BootLine({
  visible,
  label,
  value,
}: {
  visible: boolean;
  label: string;
  value?: string;
}) {
  return (
    <p
      className={cn(
        "type-metadata text-foreground-muted transition-opacity duration-200",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      <span className="text-foreground">{label}</span>
      {value ? (
        <>
          <span className="text-foreground-dim"> {"........"} </span>
          <span className="text-signal">{value}</span>
        </>
      ) : null}
    </p>
  );
}
