import type { ReactNode } from "react";

import { AimTrainer } from "@/features/games/aim/AimTrainer";
import { Reflex } from "@/features/games/reflex/Reflex";
import { Starfall } from "@/features/games/starfall/Starfall";
import { UntangleGame } from "@/features/games/UntangleGame";

/**
 * 03 / PLAY arcade layout. Each tile is a game played in place (tiles never expand or open
 * a modal) or an empty slot waiting for one. Size = columns × rows on the 6-column grid
 * (on phones the grid is 2 columns: wide tiles take the full row, 1×1 takes half).
 *
 * To add a game: build it as a client component in src/features/games/, then replace one
 * `slot` entry below with `{ id, size, title, game: <YourGame /> }`.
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
  { id: "untangle", size: "4x4", title: "Untangle", game: <UntangleGame /> },
  { id: "aim", size: "2x2", title: "Aim Trainer", game: <AimTrainer /> },
  { id: "starfall", size: "2x2", title: "Starfall", game: <Starfall /> },
  { id: "reflex", size: "2x2", title: "Reflex", game: <Reflex /> },
  { id: "slot-05", size: "2x1" },
  { id: "slot-06", size: "2x1" },
  { id: "slot-07", size: "2x1" },
  { id: "slot-08", size: "2x1" },
];
