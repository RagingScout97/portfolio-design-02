import { BootSequence } from "@/features/boot/BootSequence";
import { IdentitySection } from "@/components/sections/IdentitySection";
import { RootHero } from "@/components/sections/RootHero";

/**
 * Continuous system interface.
 * Phase D: ROOT + IDENTITY only.
 */
export default function Home() {
  return (
    <BootSequence>
      <main>
        <RootHero />
        <IdentitySection />
      </main>
    </BootSequence>
  );
}
