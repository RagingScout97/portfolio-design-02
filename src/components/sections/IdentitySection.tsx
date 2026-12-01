import { Hairline } from "@/components/system/Hairline";
import { IndexLabel } from "@/components/system/IndexLabel";
import { SystemLabel } from "@/components/system/SystemLabel";
import { IdentityTrace } from "@/components/sections/IdentityTrace";
import { WireText } from "@/components/system/WireText";
import { identityContent } from "@/data/identity";

/**
 * 01 / IDENTITY — editorial system module after ROOT.
 * Not a traditional About section.
 */
export function IdentitySection() {
  return (
    <section
      id="identity"
      aria-label="Identity"
      className="identity-section page-grid relative z-10"
    >
      <div className="identity-bridge" aria-hidden>
        <IndexLabel code="00" label="ROOT" />
        <span className="identity-bridge__rule" />
        <IndexLabel code="01" label="IDENTITY" />
      </div>

      <Hairline className="identity-rule" />

      <header className="identity-header">
        <div className="identity-marker">
          <p className="identity-code" aria-hidden>
            <WireText text={identityContent.code} />
          </p>
          <h2 className="identity-title">
            <WireText text={identityContent.title} />
          </h2>
        </div>

        <div className="identity-roles">
          {identityContent.roles.map((role, index) => (
            <div key={role} className="identity-role-row">
              {index > 0 ? (
                <SystemLabel tone="dim" className="identity-role-plus">
                  +
                </SystemLabel>
              ) : null}
              <p className="type-heading text-foreground">{role}</p>
            </div>
          ))}
        </div>
      </header>

      <div className="identity-body">
        <div className="identity-copy">
          <SystemLabel tone="muted">{identityContent.name}</SystemLabel>

          <div className="identity-headline">
            {identityContent.headline.map((line) => (
              <p key={line} className="type-heading">
                {line}
              </p>
            ))}
          </div>

          {identityContent.body.map((paragraph) => (
            <p key={paragraph} className="type-body text-foreground-muted">
              {paragraph}
            </p>
          ))}
        </div>

        <IdentityTrace />
      </div>

      <footer className="identity-offline">
        <Hairline className="mb-6" />
        <SystemLabel tone="dim">{identityContent.offline.label}</SystemLabel>
        <p className="type-metadata mt-3 text-foreground-muted">
          {identityContent.offline.items.join("  ·  ")}
        </p>
      </footer>
    </section>
  );
}
