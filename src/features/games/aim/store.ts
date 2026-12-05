/** Aim trainer persistence: settings, unlocked levels and the local scoreboard. */
import {
  COLORS,
  CROSSHAIRS,
  DEFAULT_CUSTOM,
  DEFAULT_LOOK,
  DURATIONS,
  LEVEL_COUNT,
  MODE_ORDER,
  passScore,
  type Custom,
  type LevelSel,
  type Look,
  type ModeId,
  type RunStats,
} from "./config";

const KEY = "aim-trainer.v1";
const TOP = 5;
const RECENT = 8;

export type Entry = {
  mode: ModeId;
  level: LevelSel;
  score: number;
  acc: number;
  hits: number;
  misses: number;
  extra: string | null;
  at: number;
};

export type Saved = {
  look: Look;
  custom: Custom;
  unlocked: Record<ModeId, number>;
  best: Record<string, Entry[]>;
  recent: Entry[];
};

export const boardKey = (mode: ModeId, level: LevelSel) => `${mode}:${level}`;

export function defaults(): Saved {
  return {
    look: { ...DEFAULT_LOOK },
    custom: { ...DEFAULT_CUSTOM },
    unlocked: Object.fromEntries(MODE_ORDER.map((m) => [m, 1])) as Record<ModeId, number>,
    best: {},
    recent: [],
  };
}

const num = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
const pick = <T>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const colorIds = COLORS.map((c) => c.id);
const levelSels: LevelSel[] = [1, 2, 3, 4, 5, "custom"];

function entry(v: unknown): Entry | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const mode = pick<ModeId | null>(o.mode, MODE_ORDER, null);
  const level = pick<LevelSel | null>(o.level, levelSels, null);
  if (!mode || !level) return null;
  return {
    mode,
    level,
    score: num(o.score, 0, 1e7, 0),
    acc: num(o.acc, 0, 1, 0),
    hits: num(o.hits, 0, 1e6, 0),
    misses: num(o.misses, 0, 1e6, 0),
    extra: typeof o.extra === "string" ? o.extra.slice(0, 12) : null,
    at: num(o.at, 0, 1e15, 0),
  };
}

export function load(): Saved {
  const d = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const o = JSON.parse(raw) as Record<string, unknown>;
    const l = (o.look ?? {}) as Record<string, unknown>;
    const c = (o.custom ?? {}) as Record<string, unknown>;
    const u = (o.unlocked ?? {}) as Record<string, unknown>;
    const b = (o.best ?? {}) as Record<string, unknown>;
    const best: Record<string, Entry[]> = {};
    for (const [k, list] of Object.entries(b)) {
      if (!Array.isArray(list)) continue;
      const items = list.map(entry).filter((e): e is Entry => !!e && boardKey(e.mode, e.level) === k);
      if (items.length) best[k] = items.sort((a, z) => z.score - a.score).slice(0, TOP);
    }
    return {
      look: {
        crosshair: pick(l.crosshair, CROSSHAIRS, d.look.crosshair),
        chColor: pick(l.chColor, colorIds, d.look.chColor),
        chSize: num(l.chSize, 0.6, 1.8, d.look.chSize),
        targetColor: pick(l.targetColor, colorIds, d.look.targetColor),
        sound: typeof l.sound === "boolean" ? l.sound : d.look.sound,
        lock: typeof l.lock === "boolean" ? l.lock : d.look.lock,
        sens: num(l.sens, 0.2, 3, d.look.sens),
      },
      custom: {
        duration: pick(c.duration, DURATIONS, d.custom.duration),
        size: num(c.size, 0.5, 1.6, d.custom.size),
        speed: num(c.speed, 0.4, 2.2, d.custom.speed),
        count: Math.round(num(c.count, 1, 6, d.custom.count)),
      },
      unlocked: Object.fromEntries(
        MODE_ORDER.map((m) => [m, Math.round(num(u[m], 1, LEVEL_COUNT, 1))]),
      ) as Record<ModeId, number>,
      best,
      recent: Array.isArray(o.recent)
        ? o.recent.map(entry).filter((e): e is Entry => !!e).slice(0, RECENT)
        : [],
    };
  } catch {
    return d;
  }
}

export function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full / blocked: keep playing without saving */
  }
}

export type Recorded = {
  saved: Saved;
  rank: number;
  isBest: boolean;
  passed: boolean | null;
  unlockedNext: boolean;
  prevBest: number | null;
};

/** Adds a finished run to the boards; returns the new state plus what happened. */
export function record(s: Saved, mode: ModeId, level: LevelSel, stats: RunStats, extra: string | null): Recorded {
  const e: Entry = {
    mode,
    level,
    score: stats.score,
    acc: stats.acc,
    hits: stats.hits,
    misses: stats.misses,
    extra,
    at: Date.now(),
  };
  const key = boardKey(mode, level);
  const old = s.best[key] ?? [];
  const prevBest = old.length ? old[0].score : null;
  const list = [...old, e].sort((a, z) => z.score - a.score || a.at - z.at).slice(0, TOP);
  const idx = list.indexOf(e);
  const need = passScore(mode, level);
  const passed = need == null ? null : stats.score >= need;
  let unlocked = s.unlocked;
  let unlockedNext = false;
  if (passed && level !== "custom" && level < LEVEL_COUNT && s.unlocked[mode] < level + 1) {
    unlocked = { ...s.unlocked, [mode]: level + 1 };
    unlockedNext = true;
  }
  const saved: Saved = {
    ...s,
    unlocked,
    best: { ...s.best, [key]: list },
    recent: [e, ...s.recent].slice(0, RECENT),
  };
  return {
    saved,
    rank: idx + 1,
    isBest: idx === 0 && stats.score > 0,
    passed,
    unlockedNext,
    prevBest,
  };
}
