"use client";

import { useRef } from "react";

import { SystemLabel } from "@/components/system/SystemLabel";
import { SystemLink } from "@/components/system/SystemLink";
import { triggerGlitch } from "@/features/glitch/glitchController";

/**
 * Development specimen — one controlled glitch sample.
 * Idle state remains stable.
 */
export function GlitchSpecimen() {
  const targetRef = useRef<HTMLParagraphElement>(null);

  return (
    <div className="flex flex-col gap-4">
      <SystemLabel tone="muted">GLITCH SAMPLE // EVENT</SystemLabel>
      <p
        ref={targetRef}
        data-glitch-text="SYSTEM_ONLINE"
        className="type-heading tracking-tight"
      >
        SYSTEM ONLINE
      </p>
      <SystemLink
        showArrow
        onClick={() => {
          triggerGlitch(targetRef.current, {
            overlayText: "SYST3M 0NL1NE",
            durationMs: 240,
          });
        }}
      >
        Trigger interference
      </SystemLink>
      <p className="type-micro text-foreground-dim max-w-xs">
        Idle = calm. Event = brief displacement + slice. Reduced motion disables.
      </p>
    </div>
  );
}
