"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./untangle.module.css";

const LEVELS = 6;
const START_NODES = 6;
const MAX_NODES = 16;
const PAD = 38;
const BASE_R = 5;
const INTRO_MS = 600;
const HINT_MS = 420;
const HINT_PENALTY = 3;
const WAVE_MS = 750;
const EDGE_SWEEP_MS = 260;
const POP_MS = 380;
const GRID = 24;
const STORE_KEY = "untangle.best.v1";

type Level = { n: number; edges: [number, number][]; solved: Float32Array };
type Palette = Record<
  "ink" | "muted" | "dim" | "signal" | "error" | "line" | "bg" | "surface" | "font",
  string
>;
type Best = { ms: number; moves: number };
type Bests = Record<number, Best>;
type Result = { moves: number; ms: number; bestMs: number; isNew: boolean };
type Pop = { x: number; y: number; t: number };

interface Game {
  level: Level;
  pos: Float32Array;
  flags: Uint8Array;
  radius: Float32Array;
  dx: Float32Array;
  dy: Float32Array;
  marks: Map<number, [number, number]>;
  pops: Pop[];
  edgeDelay: Float32Array;
  nodeDelay: Float32Array;
  hover: number;
  drag: number;
  focus: number;
  focusNode: number;
  adj: Uint8Array;
  offX: number;
  offY: number;
  hit: number;
  moved: boolean;
  moves: number;
  crossings: number;
  cDisp: number;
  cNext: number;
  solved: boolean;
  waveAt: number;
  lastMoved: number;
  introAt: number;
  hint: { i: number; fx: number; fy: number; t0: number } | null;
  t0: number;
  timerId: number;
  bests: Bests;
  dirty: boolean;
  w: number;
  h: number;
  dpr: number;
  reduced: boolean;
  pal: Palette | null;
  bg: HTMLCanvasElement | null;
}

function newGame(): Game {
  return {
    level: { n: 0, edges: [], solved: new Float32Array(0) },
    pos: new Float32Array(0),
    flags: new Uint8Array(0),
    radius: new Float32Array(0),
    dx: new Float32Array(0),
    dy: new Float32Array(0),
    marks: new Map(),
    pops: [],
    edgeDelay: new Float32Array(0),
    nodeDelay: new Float32Array(0),
    hover: -1,
    drag: -1,
    focus: 0,
    focusNode: -1,
    adj: new Uint8Array(0),
    offX: 0,
    offY: 0,
    hit: 22,
    moved: false,
    moves: 0,
    crossings: 0,
    cDisp: 0,
    cNext: 0,
    solved: false,
    waveAt: 0,
    lastMoved: 0,
    introAt: 0,
    hint: null,
    t0: 0,
    timerId: 0,
    bests: {},
    dirty: true,
    w: 0,
    h: 0,
    dpr: 1,
    reduced: false,
    pal: null,
    bg: null,
  };
}

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const pad2 = (v: number) => String(v).padStart(2, "0");
const fmt = (ms: number) => {
  const sec = Math.floor(ms / 1000);
  return `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
};

function nodesFor(level: number) {
  return Math.min(MAX_NODES, START_NODES + 2 * (level - 1));
}

function ccw(ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segCross(p: Float32Array, a: number, b: number, c: number, d: number) {
  if (a === c || a === d || b === c || b === d) return false;
  const [ax, ay, bx, by] = [p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1]];
  const [cx, cy, dx, dy] = [p[c * 2], p[c * 2 + 1], p[d * 2], p[d * 2 + 1]];
  return (
    ccw(ax, ay, bx, by, cx, cy) * ccw(ax, ay, bx, by, dx, dy) < 0 &&
    ccw(cx, cy, dx, dy, ax, ay) * ccw(cx, cy, dx, dy, bx, by) < 0
  );
}

/** Random points + shortest-first non-crossing edges (planar by construction), thinned. */
function generate(n: number): Level {
  const pts = new Float32Array(n * 2);
  for (let i = 0; i < n; ) {
    const x = 0.05 + Math.random() * 0.9;
    const y = 0.05 + Math.random() * 0.9;
    let ok = true;
    for (let j = 0; j < i; j++) {
      if (Math.hypot(pts[j * 2] - x, pts[j * 2 + 1] - y) < 0.12) ok = false;
    }
    if (ok) {
      pts[i * 2] = x;
      pts[i * 2 + 1] = y;
      i++;
    }
  }
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      pairs.push([i, j, Math.hypot(pts[i * 2] - pts[j * 2], pts[i * 2 + 1] - pts[j * 2 + 1])]);
    }
  }
  pairs.sort((a, b) => a[2] - b[2]);
  const all: [number, number][] = [];
  for (const [a, b] of pairs) {
    if (!all.some(([c, d]) => segCross(pts, a, b, c, d))) all.push([a, b]);
  }
  const target = Math.round(n * 1.7);
  const deg = new Array<number>(n).fill(0);
  all.forEach(([a, b]) => (deg[a]++, deg[b]++));
  const order = all.map((_, i) => i).sort(() => Math.random() - 0.5);
  const drop = new Set<number>();
  for (const i of order) {
    if (all.length - drop.size <= target) break;
    const [a, b] = all[i];
    if (deg[a] > 2 && deg[b] > 2) {
      drop.add(i);
      deg[a]--;
      deg[b]--;
    }
  }
  return { n, edges: all.filter((_, i) => !drop.has(i)), solved: pts };
}

/** Put nodes on a circle in random order; retry until something crosses. */
function scramble(s: Game) {
  const { n, edges } = s.level;
  for (let tries = 0; tries < 20; tries++) {
    const perm = Array.from({ length: n }, (_, i) => i).sort(() => Math.random() - 0.5);
    perm.forEach((node, slot) => {
      const t = (slot / n) * Math.PI * 2;
      s.pos[node * 2] = 0.5 + Math.cos(t) * 0.42;
      s.pos[node * 2 + 1] = 0.5 + Math.sin(t) * 0.42;
    });
    let any = false;
    for (let i = 0; i < edges.length && !any; i++) {
      for (let j = i + 1; j < edges.length; j++) {
        if (segCross(s.pos, edges[i][0], edges[i][1], edges[j][0], edges[j][1])) {
          any = true;
          break;
        }
      }
    }
    if (any) return;
  }
}

/** Recount crossings, flag edges, record intersection points, queue pop markers for removed ones. */
function analyze(s: Game): number {
  const { edges } = s.level;
  const p = s.pos;
  s.flags.fill(0);
  const next = new Map<number, [number, number]>();
  let total = 0;
  for (let i = 0; i < edges.length; i++) {
    const [a, b] = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const [c, d] = edges[j];
      if (!segCross(p, a, b, c, d)) continue;
      total++;
      s.flags[i] = s.flags[j] = 1;
      const d1 = ccw(p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1], p[c * 2], p[c * 2 + 1]);
      const d2 = ccw(p[a * 2], p[a * 2 + 1], p[b * 2], p[b * 2 + 1], p[d * 2], p[d * 2 + 1]);
      const t = d1 / (d1 - d2);
      next.set(i * 4096 + j, [
        p[c * 2] + t * (p[d * 2] - p[c * 2]),
        p[c * 2 + 1] + t * (p[d * 2 + 1] - p[c * 2 + 1]),
      ]);
    }
  }
  const now = performance.now();
  for (const [k, m] of s.marks) {
    if (!next.has(k)) s.pops.push({ x: m[0], y: m[1], t: now });
  }
  s.marks = next;
  s.crossings = total;
  s.dirty = true;
  return total;
}

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string) => cs.getPropertyValue(name).trim();
  return {
    ink: v("--foreground"),
    muted: v("--foreground-muted"),
    dim: v("--foreground-dim"),
    signal: v("--signal"),
    error: v("--error"),
    line: v("--line"),
    bg: v("--background"),
    surface: v("--surface"),
    font: v("--font-system") || "monospace",
  };
}

function loadBests(): Bests {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    const out: Bests = {};
    if (parsed && typeof parsed === "object") {
      for (const [k, val] of Object.entries(parsed as Record<string, unknown>)) {
        const lv = Number(k);
        const b = val as Partial<Best> | null;
        if (lv >= 1 && lv <= LEVELS && b && typeof b.ms === "number" && typeof b.moves === "number") {
          out[lv] = { ms: b.ms, moves: b.moves };
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveBests(b: Bests) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(b));
  } catch {
    /* storage unavailable: game still works */
  }
}

/** Render the static blueprint layer (dot grid + registration marks) once per resize. */
function buildBackdrop(pal: Palette, w: number, h: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const x = c.getContext("2d");
  if (!x) return c;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.fillStyle = pal.ink;
  x.globalAlpha = 0.07;
  for (let gx = GRID / 2; gx < w; gx += GRID) {
    for (let gy = GRID / 2; gy < h; gy += GRID) x.fillRect(gx - 0.5, gy - 0.5, 1, 1);
  }
  // Registration marks: circle + crosshair in each corner.
  x.globalAlpha = 0.4;
  x.strokeStyle = pal.muted;
  x.lineWidth = 1;
  const inset = 16;
  for (const [cx, cy] of [
    [inset, inset],
    [w - inset, inset],
    [inset, h - inset],
    [w - inset, h - inset],
  ]) {
    x.beginPath();
    x.arc(cx, cy, 3.5, 0, Math.PI * 2);
    x.moveTo(cx - 9, cy);
    x.lineTo(cx + 9, cy);
    x.moveTo(cx, cy - 9);
    x.lineTo(cx, cy + 9);
    x.stroke();
  }
  // Edge ticks along the top and left borders.
  x.globalAlpha = 0.22;
  x.beginPath();
  for (let tx = GRID * 2; tx < w - GRID; tx += GRID * 4) {
    x.moveTo(tx + 0.5, 0);
    x.lineTo(tx + 0.5, 5);
  }
  for (let ty = GRID * 2; ty < h - GRID; ty += GRID * 4) {
    x.moveTo(0, ty + 0.5);
    x.lineTo(5, ty + 0.5);
  }
  x.stroke();
  return c;
}

export function UntangleGame({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const crossRef = useRef<HTMLElement>(null);
  const timeRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [level, setLevel] = useState(1);
  const [crossings, setCrossings] = useState(0);
  const [moves, setMoves] = useState(0);
  const [solved, setSolved] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [bests, setBests] = useState<Bests>({});
  const [announce, setAnnounce] = useState("");

  const g = useRef<Game>(newGame());
  const api = useRef<{ start: (lvl: number, fresh: boolean) => void; hint: () => void }>({
    start: () => {},
    hint: () => {},
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = g.current;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    s.reduced = mq.matches;
    const onMq = () => (s.reduced = mq.matches);
    mq.addEventListener("change", onMq);
    s.pal = readPalette();

    const writeTime = (ms: number) => {
      if (timeRef.current) timeRef.current.textContent = fmt(ms);
    };
    const writeCross = (v: number) => {
      if (crossRef.current) crossRef.current.textContent = pad2(v);
    };
    const stopTimer = () => {
      if (s.timerId) window.clearInterval(s.timerId);
      s.timerId = 0;
    };
    const startTimer = () => {
      if (s.t0) return;
      s.t0 = performance.now();
      s.timerId = window.setInterval(() => writeTime(performance.now() - s.t0), 1000);
    };

    const start = (lvl: number, fresh: boolean) => {
      stopTimer();
      s.t0 = 0;
      writeTime(0);
      if (fresh) s.level = generate(nodesFor(lvl));
      const { n, edges } = s.level;
      s.pos = new Float32Array(n * 2);
      s.flags = new Uint8Array(edges.length);
      s.radius = new Float32Array(n).fill(BASE_R);
      s.dx = new Float32Array(n);
      s.dy = new Float32Array(n);
      s.edgeDelay = new Float32Array(edges.length);
      s.nodeDelay = new Float32Array(n);
      s.adj = new Uint8Array(n * n);
      for (const [a, b] of edges) s.adj[a * n + b] = s.adj[b * n + a] = 1;
      s.hover = s.drag = -1;
      s.focus = 0;
      s.focusNode = -1;
      s.hint = null;
      s.moves = 0;
      s.solved = false;
      s.marks = new Map();
      s.pops = [];
      scramble(s);
      const c = analyze(s);
      s.pops = [];
      s.cDisp = c;
      writeCross(c);
      s.introAt = performance.now();
      s.dirty = true;
      s.bests = loadBests();
      canvas.style.cursor = "";
      setLevel(lvl);
      setMoves(0);
      setSolved(false);
      setResult(null);
      setCrossings(c);
      setBests(s.bests);
      setAnnounce(`Level ${lvl} of ${LEVELS}. ${c} crossings. Drag nodes until no lines cross.`);
    };

    const solve = (from: number) => {
      s.solved = true;
      s.lastMoved = from;
      s.hover = s.drag = -1;
      stopTimer();
      const ms = s.t0 ? performance.now() - s.t0 : 0;
      writeTime(ms);
      // Wave: BFS distance from the node that was just placed.
      const { n, edges } = s.level;
      const dist = new Int16Array(n).fill(-1);
      const queue = [from];
      dist[from] = 0;
      let maxd = 0;
      for (let qi = 0; qi < queue.length; qi++) {
        const u = queue[qi];
        for (let v = 0; v < n; v++) {
          if (s.adj[u * n + v] && dist[v] < 0) {
            dist[v] = dist[u] + 1;
            maxd = Math.max(maxd, dist[v]);
            queue.push(v);
          }
        }
      }
      for (let i = 0; i < n; i++) if (dist[i] < 0) dist[i] = maxd + 1;
      const span = WAVE_MS - EDGE_SWEEP_MS;
      const denom = Math.max(1, maxd + 1);
      for (let i = 0; i < n; i++) s.nodeDelay[i] = (dist[i] / denom) * span;
      edges.forEach(([a, b], i) => (s.edgeDelay[i] = (Math.min(dist[a], dist[b]) / denom) * span));
      s.waveAt = performance.now();
      s.dirty = true;
      const prev = s.bests[level0()];
      const isNew = !prev || ms < prev.ms;
      const next: Best = { ms: prev ? Math.min(prev.ms, ms) : ms, moves: prev ? Math.min(prev.moves, s.moves) : s.moves };
      s.bests = { ...s.bests, [level0()]: next };
      saveBests(s.bests);
      setBests(s.bests);
      setMoves(s.moves);
      setResult({ moves: s.moves, ms, bestMs: next.ms, isNew });
      setSolved(true);
      setAnnounce(`Solved in ${s.moves} moves, ${fmt(ms)}.`);
    };
    // Current level lives in React state; mirror it so the loop never reads stale closures.
    let curLevel = 1;
    const level0 = () => curLevel;
    const startTracked = (lvl: number, fresh: boolean) => {
      curLevel = lvl;
      start(lvl, fresh);
    };

    const hint = () => {
      if (s.solved || s.hint || s.drag >= 0 || s.level.n === 0) return;
      const n = s.level.n;
      const dist = (i: number) =>
        Math.hypot(s.pos[i * 2] - s.level.solved[i * 2], s.pos[i * 2 + 1] - s.level.solved[i * 2 + 1]);
      const bad = new Uint8Array(n);
      s.level.edges.forEach(([a, b], i) => {
        if (s.flags[i]) bad[a] = bad[b] = 1;
      });
      let best = -1;
      let bestD = 0.02;
      for (const pass of [true, false]) {
        for (let i = 0; i < n; i++) {
          if (pass && !bad[i]) continue;
          const d = dist(i);
          if (d > bestD) {
            bestD = d;
            best = i;
          }
        }
        if (best >= 0) break;
      }
      if (best < 0) return;
      startTimer();
      s.moves += HINT_PENALTY;
      setMoves(s.moves);
      s.hint = { i: best, fx: s.pos[best * 2], fy: s.pos[best * 2 + 1], t0: performance.now() };
      s.lastMoved = best;
      s.dirty = true;
      setAnnounce(`Hint: node ${pad2(best)} moves to a safe spot. Penalty ${HINT_PENALTY} moves.`);
    };

    api.current = { start: startTracked, hint };

    const resize = () => {
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.w = canvas.clientWidth;
      s.h = canvas.clientHeight;
      canvas.width = Math.round(s.w * s.dpr);
      canvas.height = Math.round(s.h * s.dpr);
      s.pal = readPalette();
      s.bg = buildBackdrop(s.pal, s.w, s.h, s.dpr);
      s.dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();
    startTracked(1, true);

    const ring = (x: number, y: number, r: number, color: string, alpha: number, lw = 1) => {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
      ctx.stroke();
    };

    let raf = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const pal = s.pal;
      if (!pal || !s.w || s.level.n === 0) return;
      const { n, edges } = s.level;
      const reduced = s.reduced;
      let animating = false;

      // Focus (hover/drag highlight) easing.
      const hot = s.drag >= 0 ? s.drag : s.hover;
      if (hot >= 0) s.focusNode = hot;
      const ft = hot >= 0 ? 1 : 0;
      if (reduced || Math.abs(ft - s.focus) < 0.02) s.focus = ft;
      else {
        s.focus += (ft - s.focus) * 0.28;
        animating = true;
      }
      // Node radius easing.
      for (let i = 0; i < n; i++) {
        const target = i === s.drag ? BASE_R * 1.5 : i === s.hover ? BASE_R * 1.25 : BASE_R;
        const r = reduced ? target : s.radius[i] + (target - s.radius[i]) * 0.3;
        if (Math.abs(r - s.radius[i]) > 0.01) animating = true;
        s.radius[i] = r;
      }
      // Hint glide.
      if (s.hint) {
        const hnt = s.hint;
        const t = reduced ? 1 : clamp01((now - hnt.t0) / HINT_MS);
        const e = easeInOut(t);
        s.pos[hnt.i * 2] = hnt.fx + (s.level.solved[hnt.i * 2] - hnt.fx) * e;
        s.pos[hnt.i * 2 + 1] = hnt.fy + (s.level.solved[hnt.i * 2 + 1] - hnt.fy) * e;
        const before = s.crossings;
        const c = analyze(s);
        animating = true;
        if (t >= 1) {
          s.hint = null;
          setCrossings(c);
          if (c === 0) solve(hnt.i);
          else if (c !== before) setAnnounce(`${c} crossings`);
          else setAnnounce(`${c} crossings`);
        }
      }
      // Intro.
      const introT = reduced ? 1 : clamp01((now - s.introAt) / INTRO_MS);
      if (introT < 1) animating = true;
      // Crossing counter tween (writes a DOM node, not React state).
      if (s.cDisp !== s.crossings) {
        if (reduced) {
          s.cDisp = s.crossings;
          writeCross(s.cDisp);
        } else if (now >= s.cNext) {
          s.cDisp += Math.sign(s.crossings - s.cDisp);
          s.cNext = now + 55;
          writeCross(s.cDisp);
        }
        if (s.cDisp !== s.crossings) animating = true;
      }
      // Pops, pulse, wave.
      s.pops = s.pops.filter((p) => now - p.t < POP_MS);
      if (s.pops.length && !reduced) animating = true;
      else if (s.pops.length) s.pops = [];
      if (s.crossings > 0 && !reduced && introT >= 1) animating = true;
      const waveT = s.solved ? (reduced ? WAVE_MS : now - s.waveAt) : 0;
      if (s.solved && waveT < WAVE_MS) animating = true;

      if (!animating && !s.dirty) return;
      s.dirty = false;

      const { w, h, dpr, pos } = s;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      if (s.bg) ctx.drawImage(s.bg, 0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const nodeT = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = introT >= 1 ? 1 : easeOut(clamp01((introT - (i / n) * 0.35) / 0.65));
        nodeT[i] = t;
        const bx = PAD + pos[i * 2] * (w - PAD * 2);
        const by = PAD + pos[i * 2 + 1] * (h - PAD * 2);
        s.dx[i] = cx + (bx - cx) * t;
        s.dy[i] = cy + (by - cy) * t;
      }
      const ep = introT >= 1 ? 1 : easeOut(clamp01((introT - 0.3) / 0.7));
      const f = s.focus;
      const fn = s.focusNode;

      // Edges.
      ctx.lineCap = "round";
      for (let i = 0; i < edges.length; i++) {
        let [a, b] = edges[i];
        const bad = s.flags[i] === 1;
        const incident = fn >= 0 && (a === fn || b === fn);
        let base = bad && !s.solved ? 0.8 : 0.42;
        if (f > 0 && !incident) base *= 1 - 0.72 * f;
        if (f > 0 && incident) base *= 1 - f;
        const x1 = s.dx[a];
        const y1 = s.dy[a];
        const x2 = x1 + (s.dx[b] - x1) * ep;
        const y2 = y1 + (s.dy[b] - y1) * ep;
        ctx.lineWidth = 1;
        ctx.strokeStyle = bad && !s.solved ? pal.error : pal.ink;
        ctx.globalAlpha = base;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        if (incident && f > 0 && !s.solved) {
          ctx.strokeStyle = pal.signal;
          ctx.globalAlpha = 0.95 * f;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        if (s.solved) {
          // Sweep signal from the end nearer the wave origin.
          if (s.nodeDelay[b] < s.nodeDelay[a]) [a, b] = [b, a];
          const p = reduced ? 1 : clamp01((waveT - s.edgeDelay[i]) / EDGE_SWEEP_MS);
          if (p > 0) {
            ctx.strokeStyle = pal.signal;
            ctx.globalAlpha = 0.95;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(s.dx[a], s.dy[a]);
            ctx.lineTo(s.dx[a] + (s.dx[b] - s.dx[a]) * p, s.dy[a] + (s.dy[b] - s.dy[a]) * p);
            ctx.stroke();
          }
        }
      }
      ctx.lineCap = "butt";

      // Crossing markers (drafting X + pulse ring) and pop-out rings.
      if (introT >= 1) {
        const ph = reduced ? 0 : (now % 1400) / 1400;
        ctx.strokeStyle = pal.error;
        ctx.lineWidth = 1.25;
        for (const [mx, my] of s.marks.values()) {
          const x = PAD + mx * (w - PAD * 2);
          const y = PAD + my * (h - PAD * 2);
          ctx.globalAlpha = 0.95;
          ctx.beginPath();
          ctx.moveTo(x - 4, y - 4);
          ctx.lineTo(x + 4, y + 4);
          ctx.moveTo(x + 4, y - 4);
          ctx.lineTo(x - 4, y + 4);
          ctx.stroke();
          if (!reduced) ring(x, y, 7 + ph * 6, pal.error, 0.55 * (1 - ph), 1);
          else ring(x, y, 8, pal.error, 0.5, 1);
        }
        for (const p of s.pops) {
          const t = (now - p.t) / POP_MS;
          const x = PAD + p.x * (w - PAD * 2);
          const y = PAD + p.y * (h - PAD * 2);
          ring(x, y, 4 + easeOut(t) * 14, pal.signal, 1 - t, 1.25);
        }
      }

      // Nodes.
      ctx.font = `9px ${pal.font}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      for (let i = 0; i < n; i++) {
        const x = s.dx[i];
        const y = s.dy[i];
        const r = s.radius[i];
        const t = nodeT[i];
        const isHot = i === fn;
        const isNb = fn >= 0 && s.adj[fn * n + i] === 1;
        const lit = isHot || isNb;
        let a = t;
        if (f > 0 && !lit) a *= 1 - 0.6 * f;
        const reached = s.solved && (reduced || waveT >= s.nodeDelay[i]);

        ctx.globalAlpha = a;
        ctx.fillStyle = pal.bg;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
        ctx.fill();
        if (reached) ring(x, y, r, pal.signal, a, 1.5);
        else {
          ring(x, y, r, pal.ink, a * (lit ? 1 - f : 1), 1.25);
          if (lit && f > 0) ring(x, y, r, pal.signal, a * f, 1.5);
        }
        // centre pip
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = reached || (lit && f > 0.5) ? pal.signal : pal.ink;
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();

        if (isHot && f > 0 && !s.solved) {
          ring(x, y, r + 4, pal.signal, 0.4 * f, 1);
        }
        if (i === s.drag) {
          ctx.setLineDash([3, 3]);
          ring(x, y, r + 9, pal.signal, 0.9, 1);
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = a * (lit && f > 0 ? 0.9 : 0.75);
        ctx.fillStyle = lit && f > 0 ? pal.ink : pal.dim;
        ctx.fillText(pad2(i), x + r + 5, y - r - 4);
      }

      // Live coordinates for the dragged node.
      if (s.drag >= 0) {
        const i = s.drag;
        const label = `X ${String(Math.round(pos[i * 2] * 100)).padStart(3, "0")}  Y ${String(Math.round(pos[i * 2 + 1] * 100)).padStart(3, "0")}`;
        ctx.font = `10px ${pal.font}`;
        const tw = ctx.measureText(label).width;
        let lx = s.dx[i] + 16;
        if (lx + tw + 8 > w) lx = s.dx[i] - 16 - tw - 8;
        const ly = Math.max(14, s.dy[i] - 24);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = pal.bg;
        ctx.fillRect(lx - 4, ly - 8, tw + 8, 16);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = pal.signal;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 3.5, ly - 7.5, tw + 7, 15);
        ctx.fillStyle = pal.signal;
        ctx.fillText(label, lx, ly + 0.5);
      }

      // Board caption.
      ctx.globalAlpha = 0.7;
      ctx.font = `9px ${pal.font}`;
      ctx.fillStyle = pal.dim;
      ctx.textAlign = "left";
      ctx.fillText(`LV ${pad2(curLevel)}  N ${pad2(n)}  E ${pad2(edges.length)}`, 32, h - 16);
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);

    const local = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top] as const;
    };
    const nx = (i: number) => PAD + s.pos[i * 2] * (s.w - PAD * 2);
    const ny = (i: number) => PAD + s.pos[i * 2 + 1] * (s.h - PAD * 2);
    const pick = (mx: number, my: number) => {
      let best = -1;
      let bd = s.hit;
      for (let i = 0; i < s.level.n; i++) {
        const d = Math.hypot(nx(i) - mx, ny(i) - my);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };
    const locked = () =>
      s.solved || s.hint !== null || (!s.reduced && performance.now() - s.introAt < INTRO_MS);

    const down = (e: PointerEvent) => {
      s.hit = e.pointerType === "mouse" ? 22 : 30;
      if (locked()) return;
      const [mx, my] = local(e);
      const i = pick(mx, my);
      if (i < 0) return;
      s.drag = s.hover = i;
      s.offX = nx(i) - mx;
      s.offY = ny(i) - my;
      s.moved = false;
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
      startTimer();
      s.dirty = true;
    };
    const move = (e: PointerEvent) => {
      const [mx, my] = local(e);
      if (s.drag >= 0) {
        const px = (mx + s.offX - PAD) / (s.w - PAD * 2);
        const py = (my + s.offY - PAD) / (s.h - PAD * 2);
        s.pos[s.drag * 2] = Math.min(1, Math.max(0, px));
        s.pos[s.drag * 2 + 1] = Math.min(1, Math.max(0, py));
        s.moved = true;
        const prev = s.crossings;
        const c = analyze(s);
        if (c !== prev) setCrossings(c);
      } else if (e.pointerType === "mouse") {
        s.hit = 22;
        const i = locked() ? -1 : pick(mx, my);
        if (i !== s.hover) {
          s.hover = i;
          canvas.style.cursor = i >= 0 ? "grab" : "";
          s.dirty = true;
        }
      }
    };
    const up = (e: PointerEvent) => {
      if (s.drag < 0) return;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      const i = s.drag;
      s.drag = -1;
      if (e.pointerType !== "mouse") s.hover = -1;
      canvas.style.cursor = s.hover >= 0 ? "grab" : "";
      s.dirty = true;
      if (s.moved) {
        s.moves++;
        s.lastMoved = i;
        setMoves(s.moves);
        setCrossings(s.crossings);
        if (s.crossings === 0) solve(i);
        else setAnnounce(`${s.crossings} crossings`);
      }
    };
    const leave = () => {
      if (s.drag < 0 && s.hover !== -1) {
        s.hover = -1;
        canvas.style.cursor = "";
        s.dirty = true;
      }
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("pointerleave", leave);

    return () => {
      cancelAnimationFrame(raf);
      stopTimer();
      ro.disconnect();
      mq.removeEventListener("change", onMq);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("pointerleave", leave);
    };
  }, []);

  // Move focus to the result card's primary action when the level is solved.
  useEffect(() => {
    if (solved) nextRef.current?.focus({ preventScroll: true });
  }, [solved, result]);

  const atMax = level >= LEVELS;
  const best = bests[level];
  const goNext = () => api.current.start(atMax ? 1 : level + 1, true);

  return (
    <section className={`${styles.root} ${className ?? ""}`} aria-label="Untangle puzzle">
      <div className={styles.hud}>
        <div className={styles.head}>
          <h3 className={styles.title}>Untangle</h3>
          <ol className={styles.ticks} aria-label="Level progress">
            {Array.from({ length: LEVELS }, (_, i) => {
              const lv = i + 1;
              const cls = [
                styles.tick,
                lv === level ? styles.tickNow : "",
                bests[lv] ? styles.tickDone : "",
              ].join(" ");
              return (
                <li
                  key={lv}
                  className={cls}
                  aria-current={lv === level ? "step" : undefined}
                >
                  <span className={styles.sr}>
                    Level {lv}
                    {bests[lv] ? ", completed" : ""}
                  </span>
                </li>
              );
            })}
          </ol>
          <span className={styles.lvl}>
            LV {pad2(level)}/{pad2(LEVELS)}
          </span>
        </div>
        <dl className={styles.stats}>
          <div className={`${styles.cell} ${solved ? styles.ok : crossings > 0 ? styles.bad : ""}`}>
            <dt>Crossings</dt>
            <dd>
              <b ref={crossRef}>00</b>
            </dd>
          </div>
          <div className={styles.cell}>
            <dt>Moves</dt>
            <dd>
              <b>{pad2(moves)}</b>
            </dd>
          </div>
          <div className={styles.cell}>
            <dt>Time</dt>
            <dd>
              <b ref={timeRef}>00:00</b>
            </dd>
          </div>
          <div className={styles.cell}>
            <dt>Best</dt>
            <dd>
              <b className={styles.dimVal}>
                {best ? `${fmt(best.ms)} / ${pad2(best.moves)}` : "--:-- / --"}
              </b>
            </dd>
          </div>
        </dl>
      </div>
      <div className={styles.stage}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          role="img"
          aria-label={`Untangle board, level ${level} of ${LEVELS}. Goal: drag the nodes until none of the connecting lines cross.`}
        />
        {solved && result && (
          <div className={styles.card} role="group" aria-label="Level result">
            <p className={styles.cardText}>
              <b className={styles.cardOk}>Solved</b>
              <span>{result.moves} moves</span>
              <span>{fmt(result.ms)}</span>
              <span>
                best {fmt(result.bestMs)}
                {result.isNew ? " / new" : ""}
              </span>
            </p>
            <button
              ref={nextRef}
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={goNext}
            >
              {atMax ? "Restart" : "Next level"}
            </button>
          </div>
        )}
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.btn}
          onClick={() => api.current.hint()}
          disabled={solved}
        >
          Hint <span className={styles.penalty}>+{HINT_PENALTY}</span>
        </button>
        <button type="button" className={styles.btn} onClick={() => api.current.start(level, false)}>
          Reshuffle
        </button>
        <button type="button" className={styles.btn} onClick={goNext} disabled={!solved}>
          {atMax ? "Restart" : "Next"}
        </button>
        <span className={styles.hintText}>Drag nodes until no lines cross</span>
      </div>
      <div className={styles.sr} role="status" aria-live="polite">
        {announce}
      </div>
    </section>
  );
}
