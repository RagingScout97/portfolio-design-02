import { IndexLabel } from "@/components/system/IndexLabel";
import { SystemLabel } from "@/components/system/SystemLabel";
import { SystemLink } from "@/components/system/SystemLink";
import { RootHeroTypography } from "@/components/sections/RootHeroTypography";
import { getContent } from "@/lib/content";
import { GraphCreature } from "@/features/creature/GraphCreature";

/**
 * 00 / ROOT — hero viewport.
 * A graph creature beside the name (portrait graph parked in features/face for later).
 */
export async function RootHero() {
  const { profile, navigation } = await getContent();
  // EXPLORE WORK opens once BUILDS has content (its nav item unlocks itself in getContent).
  const buildsOpen = navigation.some((item) => item.id === "builds" && item.available);
  const explore = profile.actions.explore;
  return (
    <section
      id="root"
      aria-label="Root"
      className="hero-root page-grid relative z-10"
    >
      <GraphCreature className="hero-face" />

      <aside className="hero-meta-name">
        <SystemLabel tone="muted">{profile.name}</SystemLabel>
      </aside>

      <aside className="hero-meta-roles">
        {profile.roles.map((role) => (
          <SystemLabel key={role} tone="dim" className="block">
            {role}
          </SystemLabel>
        ))}
      </aside>

      <aside className="hero-meta-statement" aria-label="Statement">
        {profile.statement.map((line) => (
          <p key={line} className="type-heading hero-statement-line">
            {line}
          </p>
        ))}
      </aside>

      <RootHeroTypography />

      <div className="hero-actions">
        <SystemLink
          locked={explore.locked && !buildsOpen}
          lockedHint={explore.lockedHint}
          href={explore.href ?? (buildsOpen ? "#builds" : undefined)}
        >
          {explore.label}
        </SystemLink>
        <SystemLink href={profile.actions.identity.href}>
          {profile.actions.identity.label}
        </SystemLink>
      </div>

      <a href={profile.nextSignal.href} className="hero-next group">
        <SystemLabel
          tone="dim"
          className="block transition-colors duration-150 group-hover:text-signal"
        >
          NEXT SIGNAL
        </SystemLabel>
        <IndexLabel
          code={profile.nextSignal.code}
          label={profile.nextSignal.label}
          className="mt-1"
        />
        <span
          aria-hidden
          className="mt-2 block h-8 w-px bg-line transition-colors duration-150 group-hover:bg-line-active"
        />
      </a>
    </section>
  );
}
