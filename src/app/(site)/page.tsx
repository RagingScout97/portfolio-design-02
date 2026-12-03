import { ArsenalSection } from "@/components/sections/ArsenalSection";
import { BuildsSection } from "@/components/sections/BuildsSection";
import { BootSequence } from "@/features/boot/BootSequence";
import { ExperienceSection } from "@/components/sections/ExperienceSection";
import { IdentitySection } from "@/components/sections/IdentitySection";
import { PlaygroundSection } from "@/components/sections/PlaygroundSection";
import { UplinkSection } from "@/components/sections/UplinkSection";
import { RootHero } from "@/components/sections/RootHero";

/**
 * Continuous system interface.
 * ROOT + IDENTITY + EXPERIENCE + PLAY + BUILDS + ARSENAL + UPLINK.
 */
export default function Home() {
  return (
    <BootSequence>
      <main>
        <RootHero />
        <IdentitySection />
        <ExperienceSection />
        <PlaygroundSection />
        <BuildsSection />
        <ArsenalSection />
        <UplinkSection />
      </main>
    </BootSequence>
  );
}
