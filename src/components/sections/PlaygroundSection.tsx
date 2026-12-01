import { WireText } from "@/components/system/WireText";
import { UntangleGame } from "@/features/games/UntangleGame";

/**
 * 03 / PLAY — mini games. First one: Untangle (drag nodes until no lines cross).
 */
export function PlaygroundSection() {
  return (
    <section id="playground" aria-label="Playground" className="playground-section page-grid relative z-10">
      <header className="playground-header">
        <p className="playground-code" aria-hidden>
          <WireText text="03" />
        </p>
        <h2 className="playground-title">
          <WireText text="PLAY" />
        </h2>
        <p className="playground-lede">
          Untangle. Drag the nodes until no two lines cross. Every level adds two more.
        </p>
      </header>
      <UntangleGame />
    </section>
  );
}
