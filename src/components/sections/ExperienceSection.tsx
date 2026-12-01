import { Hairline } from "@/components/system/Hairline";
import { IndexLabel } from "@/components/system/IndexLabel";
import { SystemLabel } from "@/components/system/SystemLabel";
import { ExecutionTrace } from "@/components/sections/ExecutionTrace";
import { WireText } from "@/components/system/WireText";
import { experienceContent } from "@/data/experience";

/**
 * 02 / EXPERIENCE — execution history module.
 * Not a résumé timeline.
 */
export function ExperienceSection() {
  return (
    <section
      id="experience"
      aria-label="Experience"
      className="experience-section page-grid relative z-10"
    >
      <div className="experience-bridge" aria-hidden>
        <IndexLabel code="01" label="IDENTITY" />
        <span className="experience-bridge__rule" />
        <IndexLabel code="02" label="EXPERIENCE" />
      </div>

      <Hairline className="experience-rule" />

      <header className="experience-header">
        <div className="experience-marker">
          <p className="experience-code" aria-hidden>
            <WireText text={experienceContent.code} />
          </p>
          <h2 className="experience-title">
            <WireText text={experienceContent.title} />
          </h2>
          <SystemLabel tone="muted" className="mt-4">
            {experienceContent.subtitle}
          </SystemLabel>
          <SystemLabel tone="dim" className="mt-3 block">
            {experienceContent.totalExperienceLabel}
          </SystemLabel>
        </div>

        <div className="experience-lede">
          <SystemLabel tone="dim">ORG / MODULE</SystemLabel>
          <p className="type-heading mt-3 text-foreground">
            {experienceContent.organization}
          </p>
          <SystemLabel tone="muted" className="mt-2 block">
            {experienceContent.organizationLegalName}
          </SystemLabel>
          <p className="type-body-small mt-4 text-foreground-muted max-w-sm">
            {experienceContent.lede}
          </p>
        </div>
      </header>

      <ExecutionTrace content={experienceContent} />
    </section>
  );
}
