import { UntangleGame } from "@/features/games/UntangleGame";

/**
 * 03 / PLAY — mini games. First one: Untangle (drag nodes until no lines cross).
 */
export function PlaygroundSection() {
  return (
    <section
      id="playground"
      aria-label="Playground"
      className="playground-section page-grid relative z-10"
    >
      <header className="playground-header">
        <p className="playground-code" aria-hidden>
          03
        </p>
        <h2 className="playground-title" data-glitch-hover>PLAY</h2>
        <p className="playground-lede">
          Untangle: drag nodes until no lines cross. Each level adds two.
        </p>
      </header>
      <UntangleGame />
    </section>
  );
}
