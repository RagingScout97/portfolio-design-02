/**
 * Aim trainer engine: canvas rendering, targets, input and scoring. No React here:
 * the component talks to it through methods + callbacks, and HUD numbers are pushed
 * out at ~10Hz so the loop never touches React state.
 */
import { colorValue, type Look, type RunConfig, type RunStats } from "./config";

export type EngineState = "idle" | "countdown" | "play" | "paused" | "over";
export type Hud = { score: number; left: number; acc: number | null };
export type SoundKind = "hit" | "head" | "miss" | "tick" | "go";

type Callbacks = {
  onState: (s: EngineState) => void;
  onHud: (h: Hud) => void;
  onEnd: (s: RunStats) => void;
  sound: (k: SoundKind) => void;
};

type Target = {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  tvx: number;
  tvy: number;
  born: number;
  turnAt: number;
  cell: number;
  on: boolean;
};
type Fx = { x: number; y: number; t: number; kind: "hit" | "head" | "miss" | "pop" };

const HUD_H = 34;
const PAD = 10;
const COUNTDOWN = 3000;
const MISS_COST = 25;
const FX_MS = 240;
const GRID = 3;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class AimEngine {
  state: EngineState = "idle";
  look: Look;
  reduced = false;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: Callbacks;
  private cfg: RunConfig | null = null;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private bg: HTMLCanvasElement | null = null;
  private pal = { ink: "#e8e8e3", muted: "#8a8a84", dim: "#4a4a46", line: "rgba(232,232,227,.12)", surface: "#090a0b", font: "monospace" };

  private raf = 0;
  private last = 0;
  private hudAt = 0;
  private pausedFrom: "countdown" | "play" = "play";
  private t = 0;
  private cd = 0;
  private cdShown = 0;
  private targets: Target[] = [];
  private fx: Fx[] = [];
  private nextSpawnAt = 0;
  private lastCell = -1;

  private ch = { x: 0, y: 0, visible: false };
  private down = false;
  private touch = false;
  private locked = false;

  private score = 0;
  private hits = 0;
  private misses = 0;
  private expired = 0;
  private heads = 0;
  private reactSum = 0;
  private reactN = 0;
  private onMs = 0;

  constructor(canvas: HTMLCanvasElement, look: Look, cb: Callbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    this.ctx = ctx;
    this.look = look;
    this.cb = cb;
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerdown", this.onDown);
    canvas.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointercancel", this.onUp);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("contextmenu", this.onContext);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    document.addEventListener("pointerlockchange", this.onLockChange);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    const c = this.canvas;
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointercancel", this.onUp);
    c.removeEventListener("pointerleave", this.onLeave);
    c.removeEventListener("contextmenu", this.onContext);
    c.removeEventListener("wheel", this.onWheel);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    this.releaseLock();
  }

  get running() {
    return this.state === "countdown" || this.state === "play";
  }

  // ---------------------------------------------------------------- lifecycle

  resize() {
    const c = this.canvas;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = c.clientWidth;
    this.h = c.clientHeight;
    c.width = Math.max(1, Math.round(this.w * this.dpr));
    c.height = Math.max(1, Math.round(this.h * this.dpr));
    const cs = getComputedStyle(document.documentElement);
    const v = (n: string, d: string) => cs.getPropertyValue(n).trim() || d;
    this.pal = {
      ink: v("--foreground", this.pal.ink),
      muted: v("--foreground-muted", this.pal.muted),
      dim: v("--foreground-dim", this.pal.dim),
      line: v("--line", this.pal.line),
      surface: v("--surface", this.pal.surface),
      font: v("--font-system", "monospace"),
    };
    this.bg = this.buildBackdrop();
    if (this.locked) {
      this.ch.x = clamp(this.ch.x, 0, this.w);
      this.ch.y = clamp(this.ch.y, 0, this.h);
    }
    for (const t of this.targets) this.keepInside(t);
    if (!this.raf) this.draw();
  }

  start(cfg: RunConfig) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.cfg = cfg;
    this.t = 0;
    this.cd = COUNTDOWN;
    this.cdShown = 0;
    this.targets = [];
    this.fx = [];
    this.score = this.hits = this.misses = this.expired = this.heads = 0;
    this.reactSum = this.reactN = this.onMs = 0;
    this.lastCell = -1;
    this.down = false;
    if (this.locked) {
      this.ch.x = this.w / 2;
      this.ch.y = this.h / 2;
      this.ch.visible = true;
    }
    this.setState("countdown");
    this.pushHud();
    this.loop();
  }

  pause() {
    if (!this.running) return;
    this.pausedFrom = this.state as "countdown" | "play";
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.down = false;
    this.releaseLock();
    this.setState("paused");
    this.draw();
  }

  resume() {
    if (this.state !== "paused") return;
    this.setState(this.pausedFrom);
    this.loop();
  }

  quit() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.releaseLock();
    this.targets = [];
    this.fx = [];
    this.setState("idle");
    this.draw();
  }

  /** Must be called from a user gesture (click). Falls back silently to free aim. */
  requestLock() {
    if (!this.look.lock || !window.matchMedia("(pointer: fine)").matches) return;
    try {
      const p = this.canvas.requestPointerLock() as unknown;
      if (p && typeof (p as Promise<void>).catch === "function") (p as Promise<void>).catch(() => {});
    } catch {
      /* free aim fallback */
    }
  }

  private releaseLock() {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  private setState(s: EngineState) {
    this.state = s;
    this.cb.onState(s);
  }

  private loop() {
    this.last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - this.last, 50);
      this.last = now;
      if (this.state === "countdown") {
        this.cd -= dt;
        const n = Math.ceil(this.cd / 1000);
        if (n !== this.cdShown && n > 0) {
          this.cdShown = n;
          this.cb.sound("tick");
        }
        if (this.cd <= 0) {
          this.cb.sound("go");
          this.setState("play");
          this.spawnInitial();
        }
      } else if (this.state === "play") {
        this.t += dt;
        this.update(dt);
        if (this.cfg && this.t >= this.cfg.duration * 1000) {
          this.t = this.cfg.duration * 1000;
          this.end();
          return;
        }
      }
      this.fx = this.fx.filter((f) => this.t - f.t < FX_MS);
      if (now - this.hudAt > 100) {
        this.hudAt = now;
        this.pushHud();
      }
      this.draw();
      if (this.running) this.raf = requestAnimationFrame(frame);
      else this.raf = 0;
    };
    this.raf = requestAnimationFrame(frame);
  }

  private end() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.releaseLock();
    const cfg = this.cfg!;
    const shots = this.hits + this.misses;
    const track = cfg.mode === "track";
    const stats: RunStats = {
      score: Math.max(0, Math.round(this.score)),
      hits: this.hits,
      misses: this.misses,
      shots,
      acc: track ? this.onMs / Math.max(1, this.t) : shots ? this.hits / shots : 0,
      expired: this.expired,
      avgReact: this.reactN ? this.reactSum / this.reactN : null,
      heads: this.heads,
      duration: cfg.duration,
    };
    this.targets = [];
    this.fx = [];
    this.pushHud();
    this.setState("over");
    this.draw();
    this.cb.onEnd(stats);
  }

  private pushHud() {
    const cfg = this.cfg;
    if (!cfg) return;
    const track = cfg.mode === "track";
    const shots = this.hits + this.misses;
    this.cb.onHud({
      score: Math.max(0, Math.round(this.score)),
      left: Math.max(0, cfg.duration * 1000 - this.t),
      acc: track ? (this.t > 0 ? this.onMs / this.t : null) : shots ? this.hits / shots : null,
    });
  }

  // ---------------------------------------------------------------- geometry

  private get k() {
    return clamp(Math.min(this.w, this.h) / 380, 0.7, 1.4);
  }

  private baseRadius() {
    const cfg = this.cfg!;
    const base = { gridshot: 24, flick: 22, strafe: 20, track: 28, headshot: 9 }[cfg.mode];
    return base * cfg.size * this.k;
  }

  private baseSpeed() {
    const cfg = this.cfg!;
    const base = { gridshot: 0, flick: 0, strafe: 175, track: 150, headshot: 140 }[cfg.mode];
    return base * cfg.speed * this.k;
  }

  /** Extents around (x, y) a target occupies: [left/right half, up, down]. */
  private extents(t: Target): [number, number, number] {
    if (this.cfg?.mode === "headshot") return [1.35 * t.r, 4.2 * t.r, 2.3 * t.r];
    return [t.r, t.r, t.r];
  }

  private bounds(t: Target) {
    const [hw, up, dn] = this.extents(t);
    let x0 = PAD + hw;
    let x1 = this.w - PAD - hw;
    let y0 = HUD_H + PAD / 2 + up;
    let y1 = this.h - PAD - dn;
    if (x1 < x0) x0 = x1 = this.w / 2;
    if (y1 < y0) y0 = y1 = (HUD_H + this.h) / 2;
    return { x0, x1, y0, y1 };
  }

  private keepInside(t: Target) {
    const b = this.bounds(t);
    t.x = clamp(t.x, b.x0, b.x1);
    t.y = clamp(t.y, b.y0, b.y1);
  }

  private newTarget(r: number): Target {
    return { x: 0, y: 0, r, vx: 0, vy: 0, tvx: 0, tvy: 0, born: this.t, turnAt: 0, cell: -1, on: false };
  }

  /** Random spot clear of other targets and (optionally) a minimum distance from the crosshair. */
  private place(t: Target, minFromCh: number) {
    const b = this.bounds(t);
    const [hw, up, dn] = this.extents(t);
    const span = Math.max(hw, (up + dn) / 2);
    let best = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, score: -1 };
    for (let i = 0; i < 24; i++) {
      const x = rand(b.x0, b.x1);
      const y = rand(b.y0, b.y1);
      let clear = Infinity;
      for (const o of this.targets) {
        if (o === t) continue;
        const [ohw, oup, odn] = this.extents(o);
        clear = Math.min(clear, Math.hypot(o.x - x, o.y - y) - span - Math.max(ohw, (oup + odn) / 2) - 8);
      }
      const dCh = this.ch.visible ? Math.hypot(this.ch.x - x, this.ch.y - y) : Infinity;
      const ok = clear > 0 && dCh >= minFromCh;
      const score = (ok ? 1e6 : 0) + Math.min(clear, 500) + Math.min(dCh, 500) * 0.1;
      if (score > best.score) best = { x, y, score };
      if (ok) break;
    }
    t.x = best.x;
    t.y = best.y;
  }

  private gridCell(cell: number, r: number) {
    const side = Math.min(this.w - 2 * PAD, this.h - HUD_H - 2 * PAD) * 0.86;
    const step = side / GRID;
    const ox = (this.w - side) / 2 + step / 2;
    const oy = HUD_H + (this.h - HUD_H - side) / 2 + step / 2;
    const cx = cell % GRID;
    const cy = Math.floor(cell / GRID);
    return { x: ox + cx * step, y: oy + cy * step, r: Math.min(r, step * 0.42) };
  }

  // ---------------------------------------------------------------- spawning

  private spawnInitial() {
    const cfg = this.cfg!;
    this.targets = [];
    if (cfg.mode === "flick") {
      this.nextSpawnAt = 250;
      return;
    }
    for (let i = 0; i < cfg.count; i++) this.spawn();
  }

  private spawn() {
    const cfg = this.cfg!;
    const r = this.baseRadius();
    const t = this.newTarget(r);
    const minD = Math.min(this.w, this.h);
    switch (cfg.mode) {
      case "gridshot": {
        const taken = new Set(this.targets.map((o) => o.cell));
        const free = [];
        for (let c = 0; c < GRID * GRID; c++) if (!taken.has(c) && c !== this.lastCell) free.push(c);
        if (!free.length) for (let c = 0; c < GRID * GRID; c++) if (!taken.has(c)) free.push(c);
        const cell = free[Math.floor(Math.random() * free.length)] ?? 0;
        const g = this.gridCell(cell, r);
        t.cell = cell;
        t.x = g.x;
        t.y = g.y;
        t.r = g.r;
        break;
      }
      case "flick":
        this.place(t, minD * 0.22);
        break;
      case "strafe":
      case "headshot": {
        const sp = this.baseSpeed();
        this.place(t, minD * 0.15);
        t.vx = sp * rand(0.75, 1.15) * (Math.random() < 0.5 ? -1 : 1);
        t.vy = cfg.mode === "strafe" ? sp * rand(-0.3, 0.3) : 0;
        t.turnAt = this.t + this.turnGap();
        break;
      }
      case "track": {
        this.place(t, 0);
        this.retarget(t);
        t.vx = t.tvx;
        t.vy = t.tvy;
        break;
      }
    }
    this.keepInside(t);
    this.targets.push(t);
    return t;
  }

  private turnGap() {
    return rand(320, 1150) / Math.sqrt(this.cfg!.speed);
  }

  private retarget(t: Target) {
    const sp = this.baseSpeed() * rand(0.7, 1.2);
    const a = rand(0, Math.PI * 2);
    t.tvx = Math.cos(a) * sp;
    t.tvy = Math.sin(a) * sp * 0.75;
    t.turnAt = this.t + rand(450, 1300) / Math.sqrt(this.cfg!.speed);
  }

  // ---------------------------------------------------------------- update

  private update(dt: number) {
    const cfg = this.cfg!;
    const s = dt / 1000;
    if (cfg.mode === "flick") {
      const t = this.targets[0];
      if (t && this.t - t.born >= cfg.life) {
        this.expired++;
        this.score = Math.max(0, this.score - MISS_COST);
        this.fx.push({ x: t.x, y: t.y, t: this.t, kind: "miss" });
        this.cb.sound("miss");
        this.targets = [];
        this.nextSpawnAt = this.t + rand(200, 520);
      } else if (!t && this.t >= this.nextSpawnAt) {
        this.spawn();
      }
    }
    for (const t of this.targets) {
      if (cfg.mode === "strafe" || cfg.mode === "headshot") {
        if (this.t >= t.turnAt) {
          const sp = this.baseSpeed();
          t.vx = -Math.sign(t.vx || 1) * sp * rand(0.75, 1.2);
          if (cfg.mode === "strafe") t.vy = sp * rand(-0.3, 0.3);
          t.turnAt = this.t + this.turnGap();
        }
      } else if (cfg.mode === "track") {
        if (this.t >= t.turnAt) this.retarget(t);
        const f = 1 - Math.exp(-dt / 260);
        t.vx += (t.tvx - t.vx) * f;
        t.vy += (t.tvy - t.vy) * f;
      }
      t.x += t.vx * s;
      t.y += t.vy * s;
      const b = this.bounds(t);
      if (t.x < b.x0 || t.x > b.x1) {
        t.vx = Math.abs(t.vx) * (t.x < b.x0 ? 1 : -1);
        t.tvx = Math.abs(t.tvx) * (t.x < b.x0 ? 1 : -1);
      }
      if (t.y < b.y0 || t.y > b.y1) {
        t.vy = Math.abs(t.vy) * (t.y < b.y0 ? 1 : -1);
        t.tvy = Math.abs(t.tvy) * (t.y < b.y0 ? 1 : -1);
      }
      this.keepInside(t);
    }
    if (cfg.mode === "track") {
      const t = this.targets[0];
      if (t) {
        const aiming = this.ch.visible && (!this.touch || this.down);
        t.on = aiming && Math.hypot(this.ch.x - t.x, this.ch.y - t.y) <= t.r;
        if (t.on) this.onMs += dt;
        this.score = this.onMs / 10;
      }
    }
  }

  // ---------------------------------------------------------------- shooting

  private hitTest(t: Target, x: number, y: number): "head" | "body" | null {
    const cfg = this.cfg!;
    if (cfg.mode === "headshot") {
      if (Math.hypot(x - t.x, y - (t.y - 3.1 * t.r)) <= t.r * 1.05) return "head";
      if (Math.abs(x - t.x) <= 1.35 * t.r && y >= t.y - 2.05 * t.r && y <= t.y + 2.3 * t.r) return "body";
      return null;
    }
    let r = t.r;
    if (cfg.mode === "flick") r *= this.flickScale(t);
    return Math.hypot(x - t.x, y - t.y) <= r ? "body" : null;
  }

  private flickScale(t: Target) {
    const age = clamp((this.t - t.born) / this.cfg!.life, 0, 1);
    return 1 - 0.45 * age;
  }

  private shoot() {
    const cfg = this.cfg;
    if (!cfg || this.state !== "play" || cfg.mode === "track") return;
    const { x, y } = this.ch;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const t = this.targets[i];
      const part = this.hitTest(t, x, y);
      if (!part) continue;
      this.hits++;
      let pts = 100;
      if (cfg.mode === "flick") {
        const react = this.t - t.born;
        this.reactSum += react;
        this.reactN++;
        pts = 50 + Math.round(100 * Math.max(0, 1 - react / cfg.life));
      } else if (cfg.mode === "headshot") {
        pts = part === "head" ? 150 : 50;
        if (part === "head") this.heads++;
      }
      this.score += pts;
      this.fx.push({ x, y, t: this.t, kind: part === "head" ? "head" : "hit" });
      this.fx.push({ x: t.x, y: cfg.mode === "headshot" ? t.y - t.r : t.y, t: this.t, kind: "pop" });
      this.cb.sound(part === "head" ? "head" : "hit");
      this.targets.splice(i, 1);
      if (cfg.mode === "flick") {
        this.nextSpawnAt = this.t + rand(160, 420);
      } else {
        this.lastCell = t.cell;
        this.spawn();
      }
      return;
    }
    this.misses++;
    this.score = Math.max(0, this.score - MISS_COST);
    this.fx.push({ x, y, t: this.t, kind: "miss" });
    this.cb.sound("miss");
  }

  // ---------------------------------------------------------------- input

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onMove = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
    if (this.locked) {
      this.ch.x = clamp(this.ch.x + e.movementX * this.look.sens, 0, this.w);
      this.ch.y = clamp(this.ch.y + e.movementY * this.look.sens, 0, this.h);
    } else {
      const p = this.local(e);
      this.ch.x = p.x;
      this.ch.y = p.y;
    }
    this.ch.visible = true;
  };

  private onDown = (e: PointerEvent) => {
    this.touch = e.pointerType === "touch";
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (!this.locked) {
      const p = this.local(e);
      this.ch.x = p.x;
      this.ch.y = p.y;
    }
    this.ch.visible = true;
    this.down = true;
    if (this.running) e.preventDefault();
    if (this.state === "play") this.shoot();
  };

  private onUp = () => {
    this.down = false;
  };

  private onLeave = (e: PointerEvent) => {
    if (this.locked) return;
    if (e.pointerType !== "touch") this.ch.visible = false;
    this.down = false;
    if (!this.raf) this.draw();
  };

  private onContext = (e: Event) => {
    if (this.running) e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.running) e.preventDefault();
  };

  private onLockChange = () => {
    const now = document.pointerLockElement === this.canvas;
    if (now && !this.locked) {
      this.ch.x = this.w / 2;
      this.ch.y = this.h / 2;
      this.ch.visible = true;
    }
    const lost = this.locked && !now;
    this.locked = now;
    this.canvas.dataset.locked = now ? "1" : "";
    if (lost && this.running) this.pause();
  };

  // ---------------------------------------------------------------- render

  private buildBackdrop() {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(this.w * this.dpr));
    c.height = Math.max(1, Math.round(this.h * this.dpr));
    const g = c.getContext("2d")!;
    g.scale(this.dpr, this.dpr);
    g.fillStyle = this.pal.surface;
    g.fillRect(0, 0, this.w, this.h);
    g.fillStyle = this.pal.line;
    const step = 24;
    for (let x = step / 2; x < this.w; x += step)
      for (let y = HUD_H + step / 2; y < this.h; y += step) g.fillRect(x - 0.5, y - 0.5, 1, 1);
    g.strokeStyle = this.pal.line;
    g.beginPath();
    g.moveTo(0, HUD_H + 0.5);
    g.lineTo(this.w, HUD_H + 0.5);
    g.stroke();
    return c;
  }

  draw() {
    const { ctx, w, h, dpr } = this;
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    if (this.bg) ctx.drawImage(this.bg, 0, 0, w, h);
    else ctx.clearRect(0, 0, w, h);

    const color = colorValue(this.look.targetColor);
    for (const t of this.targets) this.drawTarget(t, color);

    for (const f of this.fx) {
      const p = clamp((this.t - f.t) / FX_MS, 0, 1);
      ctx.globalAlpha = 1 - p;
      if (f.kind === "pop") {
        if (this.reduced) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 8 + p * 22, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const s = f.kind === "miss" ? 4 : 7;
        ctx.strokeStyle = f.kind === "miss" ? this.pal.muted : f.kind === "head" ? "#f2d64b" : this.pal.ink;
        ctx.lineWidth = f.kind === "miss" ? 1 : 2;
        ctx.beginPath();
        ctx.moveTo(f.x - s, f.y - s);
        ctx.lineTo(f.x - s / 2.5, f.y - s / 2.5);
        ctx.moveTo(f.x + s, f.y - s);
        ctx.lineTo(f.x + s / 2.5, f.y - s / 2.5);
        ctx.moveTo(f.x - s, f.y + s);
        ctx.lineTo(f.x - s / 2.5, f.y + s / 2.5);
        ctx.moveTo(f.x + s, f.y + s);
        ctx.lineTo(f.x + s / 2.5, f.y + s / 2.5);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    if (this.state === "countdown" || (this.state === "paused" && this.pausedFrom === "countdown")) {
      const n = Math.max(1, Math.ceil(this.cd / 1000));
      const frac = (this.cd % 1000) / 1000;
      ctx.fillStyle = this.pal.ink;
      ctx.globalAlpha = this.reduced ? 1 : 0.35 + 0.65 * frac;
      ctx.font = `700 ${Math.round(Math.min(w, h) * 0.22)}px ${this.pal.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(n), w / 2, (h + HUD_H) / 2);
      ctx.globalAlpha = 1;
    }

    const playing = this.state === "play" || this.state === "countdown";
    if (playing && this.ch.visible) this.drawCrosshair(this.ch.x, this.ch.y);
  }

  private drawTarget(t: Target, color: string) {
    const { ctx } = this;
    const mode = this.cfg?.mode;
    if (mode === "headshot") {
      const r = t.r;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(t.x - 1.35 * r, t.y - 2.05 * r, 2.7 * r, 4.35 * r, [r * 0.9, r * 0.9, r * 0.25, r * 0.25]);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 3.1 * r, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.pal.ink;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    let r = t.r;
    if (mode === "flick") r *= this.flickScale(t);
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.pal.surface;
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(t.x, t.y, r * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = this.pal.surface;
    ctx.beginPath();
    ctx.arc(t.x, t.y, Math.max(1.5, r * 0.12), 0, Math.PI * 2);
    ctx.fill();
    if (mode === "flick") {
      // remaining life as an arc
      const left = 1 - clamp((this.t - t.born) / this.cfg!.life, 0, 1);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = this.pal.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r + 4, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      ctx.stroke();
    }
    if (mode === "track") {
      ctx.globalAlpha = t.on ? 1 : 0.35;
      ctx.strokeStyle = t.on ? this.pal.ink : this.pal.muted;
      ctx.lineWidth = t.on ? 2 : 1;
      ctx.beginPath();
      ctx.arc(t.x, t.y, r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawCrosshair(x: number, y: number) {
    const { ctx } = this;
    const s = this.look.chSize;
    const col = colorValue(this.look.chColor);
    x = Math.round(x) + 0.5;
    y = Math.round(y) + 0.5;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.lineCap = "butt";
    const outline = (fn: () => void) => {
      ctx.strokeStyle = "rgba(0,0,0,0.75)";
      ctx.lineWidth = 4;
      fn();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      fn();
    };
    const lines = (gap: number, len: number) => () => {
      ctx.beginPath();
      ctx.moveTo(x - gap - len, y);
      ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y);
      ctx.lineTo(x + gap + len, y);
      ctx.moveTo(x, y - gap - len);
      ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap);
      ctx.lineTo(x, y + gap + len);
      ctx.stroke();
    };
    const dot = (r: number) => {
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.beginPath();
      ctx.arc(x, y, r + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    switch (this.look.crosshair) {
      case "cross":
        outline(lines(4 * s, 6 * s));
        break;
      case "plus":
        outline(lines(0, 8 * s));
        break;
      case "dot":
        dot(2.5 * s);
        break;
      case "circle":
        outline(() => {
          ctx.beginPath();
          ctx.arc(x, y, 9 * s, 0, Math.PI * 2);
          ctx.stroke();
        });
        dot(1.5 * s);
        break;
    }
  }
}

/** Tiny WebAudio blips. Created lazily from a user gesture. */
export function createAudio() {
  let ac: AudioContext | null = null;
  return {
    unlock() {
      try {
        ac ??= new AudioContext();
        if (ac.state === "suspended") void ac.resume();
      } catch {
        ac = null;
      }
    },
    play(kind: SoundKind) {
      if (!ac) return;
      const f = { hit: 880, head: 1320, miss: 170, tick: 520, go: 1040 }[kind];
      const dur = kind === "miss" ? 0.06 : kind === "go" ? 0.12 : 0.045;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = kind === "miss" ? "triangle" : "square";
      o.frequency.value = f;
      const t = ac.currentTime;
      g.gain.setValueAtTime(0.04, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.01);
    },
    close() {
      void ac?.close().catch(() => {});
      ac = null;
    },
  };
}
