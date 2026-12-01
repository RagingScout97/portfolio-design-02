"use client";

import { useSectionState } from "@/features/system/SectionProvider";
import { SystemLabel } from "@/components/system/SystemLabel";

/** Compact active-module readout in persistent chrome. */
export function SystemModuleStatus() {
  const { code, label } = useSectionState();

  return (
    <div className="system-module-status" aria-live="polite">
      <SystemLabel tone="dim" className="hidden sm:inline">
        MODULE
      </SystemLabel>
      <SystemLabel tone="muted">
        {code} / {label}
      </SystemLabel>
    </div>
  );
}
