import { SystemProgress } from "@/components/system/SystemProgress";
import { SystemStatus } from "@/components/system/SystemStatus";
import { SystemLabel } from "@/components/system/SystemLabel";

/**
 * Persistent system chrome — identifier, status, progress placeholder.
 * Not a marketing navbar.
 */
export function SystemChrome() {
  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40">
        <div className="page-grid flex h-[var(--chrome-h)] items-center justify-between pointer-events-auto">
          <div className="flex items-baseline gap-3">
            <SystemLabel tone="signal">R97</SystemLabel>
            <SystemLabel tone="dim" className="hidden sm:inline">
              {"//"}
            </SystemLabel>
            <SystemLabel tone="muted" className="hidden sm:inline">
              RAGINGSCOUT97
            </SystemLabel>
          </div>
          <SystemStatus />
        </div>
        <div
          aria-hidden
          className="mx-[var(--gutter)] h-px max-w-[var(--content-max)] bg-line md:mx-auto md:w-[calc(100%-2*var(--gutter))]"
        />
      </header>

      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
        <div
          aria-hidden
          className="mx-[var(--gutter)] h-px max-w-[var(--content-max)] bg-line md:mx-auto md:w-[calc(100%-2*var(--gutter))]"
        />
        <div className="page-grid flex h-[var(--chrome-b)] items-center pointer-events-auto">
          <SystemProgress />
        </div>
      </footer>
    </>
  );
}
