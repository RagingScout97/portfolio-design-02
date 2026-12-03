import { arcade } from "@/features/games/registry";

/**
 * 03 / PLAY — mini games, arranged as an arcade of tiles. Every game is played inside its
 * own tile. Layout + slots live in src/features/games/registry.tsx.
 */
export function PlaygroundSection() {
  const ready = arcade.filter((t) => t.game).length;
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
          {ready} game{ready === 1 ? "" : "s"} loaded, more slots warming up. Everything plays right here.
        </p>
      </header>

      <ul className="arcade" aria-label="Games">
        {arcade.map((tile, i) => (
          <li key={tile.id} className={`arcade__tile arcade__tile--${tile.size}${tile.game ? "" : " arcade__tile--slot"}`}>
            {tile.game ?? (
              <div className="arcade__slot" aria-label={`Empty game slot ${i + 1}`}>
                <span className="arcade__slot-code">{String(i + 1).padStart(2, "0")}</span>
                <span className="arcade__slot-label">{tile.title ?? "SLOT OPEN"}</span>
                <span className="arcade__slot-size" aria-hidden>
                  {tile.size.replace("x", "×")}
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
