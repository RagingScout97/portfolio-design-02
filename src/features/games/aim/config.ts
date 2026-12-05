/**
 * Aim trainer: modes, levels, custom difficulty, look settings and pass thresholds.
 * Pure data, shared by the engine, the store and the UI.
 */

export type ModeId = "gridshot" | "flick" | "strafe" | "track" | "headshot";
export type LevelSel = 1 | 2 | 3 | 4 | 5 | "custom";

export const LEVEL_COUNT = 5;
export const LEVELS: LevelSel[] = [1, 2, 3, 4, 5];
export const MODE_ORDER: ModeId[] = ["gridshot", "flick", "strafe", "track", "headshot"];

export const MODES: Record<
  ModeId,
  { name: string; short: string; blurb: string; extra: string | null }
> = {
  gridshot: {
    name: "Gridshot",
    short: "Grid",
    blurb: "Three targets on a grid. Clear them fast; each hit respawns one.",
    extra: "Kills/s",
  },
  flick: {
    name: "Flick",
    short: "Flick",
    blurb: "One shrinking target at a time. Faster hits score more.",
    extra: "Avg react",
  },
  strafe: {
    name: "Strafe",
    short: "Strafe",
    blurb: "Targets strafe and change direction. Lead and click.",
    extra: "Kills/s",
  },
  track: {
    name: "Track",
    short: "Track",
    blurb: "Keep the crosshair on the moving target (touch: hold on it).",
    extra: null,
  },
  headshot: {
    name: "Headshot",
    short: "Head",
    blurb: "Strafing bodies. Head 150, body 50. Miss costs 25.",
    extra: "Heads",
  },
};

/** Per-level difficulty. Index 0 = level 1. */
const SIZE = [1.3, 1.15, 1, 0.85, 0.72];
const SPEED = [0.6, 0.8, 1, 1.22, 1.45];
const LIFE = [1700, 1400, 1150, 950, 800];
const COUNT: Record<ModeId, number[]> = {
  gridshot: [3, 3, 3, 3, 3],
  flick: [1, 1, 1, 1, 1],
  strafe: [2, 2, 2, 3, 3],
  track: [1, 1, 1, 1, 1],
  headshot: [2, 2, 2, 2, 3],
};
/** Score needed to pass each level (30s runs). */
const PASS: Record<ModeId, number[]> = {
  gridshot: [3500, 4500, 5300, 6000, 6800],
  flick: [2400, 2900, 3300, 3700, 4100],
  strafe: [2500, 3200, 3800, 4400, 5000],
  track: [1500, 1700, 1900, 2100, 2300],
  headshot: [2000, 2600, 3100, 3600, 4100],
};
export const LEVEL_DURATION = 30;

export type Custom = { duration: number; size: number; speed: number; count: number };
export const DEFAULT_CUSTOM: Custom = { duration: 30, size: 1, speed: 1, count: 3 };
export const DURATIONS = [15, 30, 60, 90];

export type CrosshairStyle = "cross" | "plus" | "dot" | "circle";
export const CROSSHAIRS: CrosshairStyle[] = ["cross", "plus", "dot", "circle"];

export const COLORS: { id: string; label: string; value: string }[] = [
  { id: "signal", label: "Cyan", value: "#5ec8c5" },
  { id: "white", label: "White", value: "#e8e8e3" },
  { id: "green", label: "Green", value: "#6fdc6f" },
  { id: "yellow", label: "Yellow", value: "#f2d64b" },
  { id: "red", label: "Red", value: "#ef4f4f" },
  { id: "pink", label: "Pink", value: "#f06bc8" },
];

export type Look = {
  crosshair: CrosshairStyle;
  chColor: string;
  chSize: number;
  targetColor: string;
  sound: boolean;
  lock: boolean;
  sens: number;
};

export const DEFAULT_LOOK: Look = {
  crosshair: "cross",
  chColor: "green",
  chSize: 1,
  targetColor: "red",
  sound: true,
  lock: false,
  sens: 1,
};

export function colorValue(id: string): string {
  return (COLORS.find((c) => c.id === id) ?? COLORS[0]).value;
}

export type RunConfig = {
  mode: ModeId;
  level: LevelSel;
  duration: number;
  size: number;
  speed: number;
  count: number;
  life: number;
};

export function runConfig(mode: ModeId, level: LevelSel, custom: Custom): RunConfig {
  if (level === "custom") {
    const single = mode === "flick" || mode === "track";
    return {
      mode,
      level,
      duration: custom.duration,
      size: custom.size,
      speed: custom.speed,
      count: single ? 1 : custom.count,
      life: Math.round(1150 / custom.speed),
    };
  }
  const i = level - 1;
  return {
    mode,
    level,
    duration: LEVEL_DURATION,
    size: SIZE[i],
    speed: SPEED[i],
    count: COUNT[mode][i],
    life: LIFE[i],
  };
}

export function passScore(mode: ModeId, level: LevelSel): number | null {
  return level === "custom" ? null : PASS[mode][level - 1];
}

export function levelLabel(level: LevelSel): string {
  return level === "custom" ? "Custom" : `LV ${level}`;
}

export type RunStats = {
  score: number;
  hits: number;
  misses: number;
  shots: number;
  /** 0..1 — hits/shots, or time on target for Track. */
  acc: number;
  expired: number;
  avgReact: number | null;
  heads: number;
  duration: number;
};

/** The mode's extra stat, formatted. */
export function extraStat(mode: ModeId, s: RunStats): string | null {
  switch (mode) {
    case "gridshot":
    case "strafe":
      return (s.hits / Math.max(1, s.duration)).toFixed(2);
    case "flick":
      return s.avgReact == null ? "--" : `${Math.round(s.avgReact)}ms`;
    case "headshot":
      return s.hits ? `${Math.round((s.heads / s.hits) * 100)}%` : "--";
    default:
      return null;
  }
}
