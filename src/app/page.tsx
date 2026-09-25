import { CornerMark } from "@/components/system/CornerMark";
import { Hairline } from "@/components/system/Hairline";
import { IndexLabel } from "@/components/system/IndexLabel";
import { StatusIndicator } from "@/components/system/StatusIndicator";
import { SystemLabel } from "@/components/system/SystemLabel";
import { SystemLink } from "@/components/system/SystemLink";
import { GlitchSpecimen } from "@/features/glitch/GlitchSpecimen";

/**
 * Phase B — temporary DESIGN SPECIMEN / interface calibration.
 * Not the final homepage. Hero arrives in Phase C.
 */
export default function Home() {
  return (
    <main className="page-main page-grid relative z-10">
      <div className="flex flex-col gap-16 md:gap-20">
        {/* Header band */}
        <header className="relative grid gap-6 md:grid-cols-12 md:gap-4">
          <div className="md:col-span-7">
            <SystemLabel tone="signal">R97 / INTERFACE CALIBRATION</SystemLabel>
            <p className="type-micro mt-3 text-foreground-dim">
              PHASE B // DESIGN SYSTEM SPECIMEN — NOT PRODUCTION SURFACE
            </p>
          </div>
          <div className="flex flex-col gap-2 md:col-span-5 md:items-end md:text-right">
            <IndexLabel code="00.01" label="TOKENS" />
            <IndexLabel code="00.02" label="TYPE" />
            <IndexLabel code="00.03" label="SHELL" />
          </div>
        </header>

        <Hairline />

        {/* Display system */}
        <section className="relative grid gap-8 md:grid-cols-12">
          <CornerMark position="tl" className="-top-2 -left-2" />
          <CornerMark position="br" className="-bottom-2 -right-2" />

          <div className="md:col-span-3">
            <SystemLabel>DISPLAY SYSTEM</SystemLabel>
            <p className="type-body-small mt-4 text-foreground-muted">
              Enormous editorial grotesk. Tight tracking. Clamp-scaled. Intended
              to clip and dominate later compositions.
            </p>
          </div>

          <div className="md:col-span-9 md:pl-6">
            <h1 className="type-display-xl text-foreground overflow-hidden">
              RAGING
              <br />
              SCOUT
              <br />
              <span className="text-signal">97</span>
            </h1>
            <p className="type-display-lg mt-8 text-foreground-muted">
              Aa / 0123456789
            </p>
          </div>
        </section>

        <Hairline />

        {/* Type + color specimens */}
        <section className="grid gap-10 md:grid-cols-12">
          <div className="flex flex-col gap-6 md:col-span-5">
            <SystemLabel>TYPE SCALE</SystemLabel>
            <div className="flex flex-col gap-4">
              <p className="type-heading">Heading / Editorial</p>
              <p className="type-body text-foreground-muted">
                Body — warm off-white on near-black. Readable, calm, premium.
              </p>
              <p className="type-body-small text-foreground-muted">
                Body small — supporting copy and dense notes.
              </p>
              <p className="type-system-label text-foreground-muted">
                System label // coordinates
              </p>
              <p className="type-metadata text-foreground-dim">
                Metadata — 00 / ROOT — IND
              </p>
              <p className="type-micro text-foreground-dim">Micro / telemetry</p>
            </div>
          </div>

          <div className="flex flex-col gap-6 md:col-span-3">
            <SystemLabel>SIGNAL MAP</SystemLabel>
            <ul className="flex flex-col gap-3">
              <li className="flex items-center gap-3">
                <span className="h-3 w-3 bg-foreground" aria-hidden />
                <SystemLabel tone="default">FOREGROUND</SystemLabel>
              </li>
              <li className="flex items-center gap-3">
                <span className="h-3 w-3 bg-foreground-muted" aria-hidden />
                <SystemLabel tone="muted">MUTED</SystemLabel>
              </li>
              <li className="flex items-center gap-3">
                <span className="h-3 w-3 bg-foreground-dim" aria-hidden />
                <SystemLabel tone="dim">DIM</SystemLabel>
              </li>
              <li className="flex items-center gap-3">
                <span className="h-3 w-3 bg-signal" aria-hidden />
                <SystemLabel tone="signal">SIGNAL</SystemLabel>
              </li>
              <li className="flex items-center gap-3">
                <span className="h-3 w-3 bg-error" aria-hidden />
                <SystemLabel tone="error">ERROR</SystemLabel>
              </li>
            </ul>
          </div>

          <div className="relative border border-line bg-surface p-5 md:col-span-4">
            <CornerMark position="tl" />
            <CornerMark position="tr" />
            <CornerMark position="bl" />
            <CornerMark position="br" />
            <SystemLabel>SURFACE / LINE</SystemLabel>
            <p className="type-body-small mt-4 text-foreground-muted">
              Surface raised for framed modules. Hairlines at 1px. Cyan only as
              sparse system signal.
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <Hairline />
              <Hairline active />
              <StatusIndicator />
              <StatusIndicator state="warn" label="SYS.WARN" />
            </div>
          </div>
        </section>

        <Hairline />

        {/* Interaction + glitch */}
        <section className="grid gap-10 md:grid-cols-12">
          <div className="flex flex-col gap-5 md:col-span-5">
            <SystemLabel>INTERACTION</SystemLabel>
            <p className="type-body-small text-foreground-muted max-w-sm">
              Quiet by default. On hover the system sharpens — line extends,
              arrow shifts, signal color. No bounce.
            </p>
            <SystemLink href="#calibration">Explore work</SystemLink>
            <SystemLink href="#calibration" showArrow={false}>
              About / Identity
            </SystemLink>
          </div>

          <div
            id="calibration"
            className="relative border border-line bg-surface-raised p-5 md:col-span-7 md:p-7"
          >
            <CornerMark position="tl" />
            <CornerMark position="br" />
            <GlitchSpecimen />
          </div>
        </section>

        <Hairline />

        <footer className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <SystemLabel tone="dim">END SPECIMEN</SystemLabel>
            <p className="type-body-small mt-2 text-foreground-muted">
              Awaiting visual approval before Phase C (hero).
            </p>
          </div>
          <IndexLabel code="B" label="DESIGN DNA" className="sm:text-right" />
        </footer>
      </div>
    </main>
  );
}
