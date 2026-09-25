import { BootSequence } from "@/features/boot/BootSequence";
import { RootHero } from "@/components/sections/RootHero";

/**
 * Phase C — ROOT / hero only.
 * Later sections arrive after visual approval.
 */
export default function Home() {
  return (
    <BootSequence>
      <main>
        <RootHero />
      </main>
    </BootSequence>
  );
}
