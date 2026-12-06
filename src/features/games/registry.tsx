import type { ReactNode } from "react";

import { AimTrainer } from "@/features/games/aim/AimTrainer";
import { ExternalGame } from "@/features/games/external/ExternalGame";
import { Reflex } from "@/features/games/reflex/Reflex";
import { Starfall } from "@/features/games/starfall/Starfall";
import { UntangleGame } from "@/features/games/UntangleGame";

/**
 * 03 / PLAY arcade layout. Each tile is a game played in place (tiles never expand or open
 * a modal). Games hosted on their own site use <ExternalGame> (preview, then a live iframe). Size = columns × rows on the 6-column grid
 * (on phones the grid is 2 columns: wide tiles take the full row, 1×1 takes half).
 *
 * To add a game: build it as a client component in src/features/games/, then add
 * `{ id, size, title, game: <YourGame /> }` below. Entries without `game` render as empty slots.
 */
export type TileSize = "4x4" | "3x3" | "2x2" | "2x1" | "1x1";

export type ArcadeTile = {
  id: string;
  size: TileSize;
  /** Shown on empty slots; the game shows its own title. */
  title?: string;
  game?: ReactNode;
};

export const arcade: ArcadeTile[] = [
  { id: "untangle", size: "2x2", title: "Untangle", game: <UntangleGame /> },
  { id: "aim", size: "2x2", title: "Aim Trainer", game: <AimTrainer /> },
  { id: "starfall", size: "2x2", title: "Starfall", game: <Starfall /> },
  { id: "reflex", size: "2x2", title: "Reflex", game: <Reflex /> },
  {
    id: "spikeline",
    size: "2x2",
    title: "Spikeline",
    game: (
      <ExternalGame
        title="Spikeline"
        url="https://spikeline.ragingscout97.in"
        poster="/games/spikeline.jpg"
        blurb="Browser tactical shooter. 5v5 against bots or 1v1 online: plant or defuse the spike, first to 7 rounds."
        keys={["WASD move", "Mouse aim / fire", "F plant / defuse", "Esc pause"]}
        note="Best on desktop: keyboard + mouse."
        frame={{ w: 1280, h: 800 }}
      />
    ),
  },
  {
    id: "bitesurvive",
    size: "2x2",
    title: "BiteSurvive",
    game: (
      <ExternalGame
        title="BiteSurvive"
        url="https://bitesurvive.ragingscout97.in/"
        poster="/games/bitesurvive.jpg"
        blurb="Pixel snake survival. Eat to grow, keep your energy up, avoid walls, predator snakes and your own body."
        keys={["WASD / arrows move", "P pause"]}
        frame={{ w: 1440, h: 900 }}
      />
    ),
  },
];
