"use client";

import { IndexLabel } from "@/components/system/IndexLabel";
import { Hairline } from "@/components/system/Hairline";
import { useSectionState } from "@/features/system/SectionProvider";

/**
 * Persistent section / progress — driven by IntersectionObserver section state.
 */
export function SystemProgress() {
  const { code, label, progress } = useSectionState();
  const width = `${Math.min(100, Math.max(0, progress))}%`;
  const progressLabel = String(progress).padStart(3, "0");

  return (
    <div className="flex items-center gap-4">
      <IndexLabel code={code} label={label} />
      <div className="flex min-w-[7rem] flex-1 items-center gap-3 sm:min-w-[10rem] sm:flex-none">
        <div
          className="relative h-px flex-1 overflow-hidden bg-line"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
          aria-label="Section progress"
        >
          <div
            aria-hidden
            className="absolute inset-y-0 left-0 bg-line-active transition-[width] duration-300 ease-out"
            style={{ width }}
          />
        </div>
        <span className="type-micro text-foreground-dim tabular-nums">
          {progressLabel}%
        </span>
      </div>
      <Hairline className="hidden sm:block sm:w-8" />
    </div>
  );
}
