import { BootSequence } from "@/features/boot/BootSequence";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { IdentitySection } from "@/components/sections/IdentitySection";
import { RootHero } from "@/components/sections/RootHero";

/**
 * Continuous system interface.
 * Phase E: ROOT + IDENTITY + EXPERIENCE.
 */
export default function Home() {
  return (
    <BootSequence>
      <main>
        <RootHero />
        <IdentitySection />
        <ExperienceSection />
      </main>
    </BootSequence>
  );
}
