import { UplinkComposer } from "@/components/sections/UplinkComposer";
import { profile } from "@/data/profile";
import { social } from "@/data/social";

/**
 * 06 / UPLINK — contact. Only verified channels from src/data/social.ts.
 */
export function UplinkSection() {
  const primary = social[0];

  return (
    <section
      id="uplink"
      aria-label="Uplink"
      className="uplink-section page-grid relative z-10"
    >
      <header className="uplink-header">
        <p className="uplink-code" aria-hidden>
          06
        </p>
        <h2 className="uplink-title" data-glitch-hover>UPLINK</h2>
        <p className="uplink-lede">Open a channel.</p>
      </header>

      <div className="uplink-body">
        <ul className="uplink-channels">
          {social.map((link) => (
            <li key={link.id}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="uplink-channel"
              >
                <span className="uplink-channel__name" data-glitch-hover>
                  {link.label.toUpperCase()}
                </span>
                <span className="uplink-channel__arrow" aria-hidden>
                  ↗
                </span>
              </a>
            </li>
          ))}
        </ul>

        {primary ? (
          <UplinkComposer href={primary.href} label={primary.label} />
        ) : null}
      </div>

      <footer className="uplink-footer">
        <span>{profile.handle}</span>
        <span>{profile.location}</span>
        <span>{profile.roles.join(" / ")}</span>
      </footer>
    </section>
  );
}
