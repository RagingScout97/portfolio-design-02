import { IndexLabel } from "@/components/system/IndexLabel";
import { Hairline } from "@/components/system/Hairline";

/**
 * Persistent section / progress placeholder.
 * Scroll tracking arrives in a later phase.
 */
export function SystemProgress() {
  return (
    <div className="flex items-center gap-4">
      <IndexLabel code="00" label="ROOT" />
      <div className="flex min-w-[7rem] flex-1 items-center gap-3 sm:min-w-[10rem] sm:flex-none">
        <div className="relative h-px flex-1 overflow-hidden bg-line">
          <div
            aria-hidden
            className="absolute inset-y-0 left-0 w-[8%] bg-line-active"
          />
        </div>
        <span className="type-micro text-foreground-dim tabular-nums">000%</span>
      </div>
      <Hairline className="hidden sm:block sm:w-8" />
    </div>
  );
}
