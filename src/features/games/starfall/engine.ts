/**
 * Starfall: an endless retro vertical shooter. Pure canvas engine (no React).
 * World units are "logical pixels": the arena is 200 wide and as tall as the
 * tile's aspect allows; sprites are 1-bit bitmaps drawn crisp at that scale.
 */

export type SfState = "title" | "play" | "paused" | "over";
export type SfEnd = { score: number; wave: number; kills: number };

type Callbacks = {
  onState: (s: SfState) => void;
  onEnd: (r: SfEnd) => void;
};

const W = 200;
const PLAYER_Y_OFF = 16;
const SHIP_SPEED = 135;
const BULLET_SPEED = 230;
const FIRE_GAP = 0.22;
const RAPID_GAP = 0.11;
const INVULN = 2;
const POWER_TIME = 10;

const COL = {
  player: "#5ec8c5",
  shot: "#e8e8e3",
  enemyShot: "#ef4f4f",
  drifter: "#6fdc6f",
  diver: "#f2a93b",
  spitter: "#f06bc8",
  brute: "#ef4f4f",
  boss: "#e8e8e3",
  text: "#e8e8e3",
  dim: "#4a4a46",
};

// --------------------------------------------------------------------- sprites

const ART: Record<string, string[]> = {
  player: [
    "....#....",
    "...###...",
    "...#.#...",
    "..#####..",
    ".###.###.",
    "#########",
    "##.#.#.##",
    "#.......#",
  ],
  drifter0: [
    "..#####..",
    ".#######.",
    "##.###.##",
    "#########",
    "#.#.#.#.#",
    ".#.#.#.#.",
  ],
  drifter1: [
    "..#####..",
    ".#######.",
    "##.###.##",
    "#########",
    ".#.#.#.#.",
    "#.#.#.#.#",
  ],
  diver0: [
    "#.....#",
    "##...##",
    ".##.##.",
    ".#####.",
    "..###..",
    "..#.#..",
    "...#...",
  ],
  diver1: [
    ".#...#.",
    "##...##",
    "###.###",
    ".#####.",
    "..###..",
    "..#.#..",
    "...#...",
  ],
  spitter0: [
    "...#####...",
    ".#########.",
    "##..###..##",
    "###########",
    ".#.#...#.#.",
    "#.........#",
  ],
  spitter1: [
    "...#####...",
    ".#########.",
    "##..###..##",
    "###########",
    ".#.#...#.#.",
    ".#.......#.",
  ],
  brute0: [
    "..#########..",
    ".###########.",
    "###..###..###",
    "#############",
    "#############",
    ".##.#####.##.",
    "..##.....##..",
    ".##.......##.",
  ],
  brute1: [
    "..#########..",
    ".###########.",
    "###..###..###",
    "#############",
    "#############",
    ".##.#####.##.",
    "..##.....##..",
    "...##...##...",
  ],
  boss0: [
    "........#########........",
    ".....###############.....",
    "...###################...",
    "..###..###..###..###..##.",
    ".#######################.",
    "#########################",
    "#########################",
    ".##.###.###.###.###.###..",
    "...##..##.......##..##...",
    "..##....##.....##....##..",
  ],
  boss1: [
    "........#########........",
    ".....###############.....",
    "...###################...",
    "..##..###..###..###..###.",
    ".#######################.",
    "#########################",
    "#########################",
    "..###.###.###.###.###.##.",
    "...##..##.......##..##...",
    ".##.....##.....##.....##.",
  ],
  powW: [".###.", "#...#", "#.#.#", "#.#.#", ".###."],
  powR: [".###.", "#.#.#", "#.#.#", "#...#", ".###."],
  powS: [".###.", "#.#.#", "#...#", "#.#.#", ".###."],
  powL: [".###.", "#.#.#", "#...#", "##.##", ".###."],
  life: [".#.", "###", "#.#"],
};

type Sprite = { c: HTMLCanvasElement; w: number; h: number };

function bake(rows: string[], color: string): Sprite {
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  rows.forEach((r, y) => {
    for (let x = 0; x < r.length; x++) if (r[x] === "#") g.fillRect(x, y, 1, 1);
  });
  return { c, w, h };
}

// --------------------------------------------------------------------- types

type Kind = "drifter" | "diver" | "spitter" | "brute" | "boss";
type Enemy = {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  max: number;
  t: number;
  phase: number;
  baseX: number;
  fireAt: number;
  diving: boolean;
  flash: number;
  w: number;
  h: number;
};
type Bullet = { x: number; y: number; vx: number; vy: number };
type Power = { x: number; y: number; kind: "W" | "R" | "S" | "L" };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };

const STATS: Record<Kind, { hp: number; pts: number; color: string }> = {
  drifter: { hp: 1, pts: 100, color: COL.drifter },
  diver: { hp: 1, pts: 150, color: COL.diver },
  spitter: { hp: 2, pts: 200, color: COL.spitter },
  brute: { hp: 5, pts: 400, color: COL.brute },
  boss: { hp: 40, pts: 2500, color: COL.boss },
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class StarfallEngine {
  state: SfState = "title";
  reduced = false;

  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cb: Callbacks;
  private sprites: Record<string, Sprite> = {};
  private scale = 1;
  private dpr = 1;
  private H = 160;
  private raf = 0;
  private last = 0;
  private time = 0;

  // world
  private px = W / 2;
  private target: number | null = null;
  private keys = { left: false, right: false, fire: false };
  private pointerDown = false;
  private fireCd = 0;
  private lives = 3;
  private shield = false;
  private invuln = 0;
  private spread = 0;
  private rapid = 0;
  private dead = 0;
  private score = 0;
  private kills = 0;
  private wave = 0;
  private toSpawn = 0;
  private spawnCd = 0;
  private bossAlive = false;
  private banner = 0;
  private enemies: Enemy[] = [];
  private shots: Bullet[] = [];
  private bombs: Bullet[] = [];
  private powers: Power[] = [];
  private sparks: Spark[] = [];
  private stars: { x: number; y: number; z: number }[] = [];

  constructor(canvas: HTMLCanvasElement, cb: Callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.cb = cb;
    for (const [k, rows] of Object.entries(ART)) {
      const base = k.replace(/[01]$/, "");
      const color =
        base in STATS
          ? STATS[base as Kind].color
          : k === "player" || k === "life"
            ? COL.player
            : k.startsWith("pow")
              ? COL.text
              : COL.text;
      this.sprites[k] = bake(rows, color);
    }
    this.sprites.playerHit = bake(ART.player, COL.text);
    for (let i = 0; i < 60; i++) this.stars.push({ x: rand(0, W), y: rand(0, 400), z: rand(0.2, 1) });
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("pointerleave", this.onPointerLeave);
    canvas.addEventListener("keydown", this.onKeyDown);
    canvas.addEventListener("keyup", this.onKeyUp);
    canvas.addEventListener("blur", this.clearKeys);
    canvas.addEventListener("contextmenu", this.onContext);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    const c = this.canvas;
    c.removeEventListener("pointermove", this.onPointerMove);
    c.removeEventListener("pointerdown", this.onPointerDown);
    c.removeEventListener("pointerup", this.onPointerUp);
    c.removeEventListener("pointercancel", this.onPointerUp);
    c.removeEventListener("pointerleave", this.onPointerLeave);
    c.removeEventListener("keydown", this.onKeyDown);
    c.removeEventListener("keyup", this.onKeyUp);
    c.removeEventListener("blur", this.clearKeys);
    c.removeEventListener("contextmenu", this.onContext);
  }

  resize() {
    const c = this.canvas;
    const w = c.clientWidth;
    const h = c.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(w * this.dpr));
    c.height = Math.max(1, Math.round(h * this.dpr));
    this.scale = w / W || 1;
    this.H = Math.max(120, h / this.scale);
    for (const e of this.enemies) e.x = clamp(e.x, e.w / 2, W - e.w / 2);
    if (!this.raf) this.draw();
  }

  // ------------------------------------------------------------------- lifecycle

  start() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.px = W / 2;
    this.target = null;
    this.clearKeys();
    this.fireCd = 0;
    this.lives = 3;
    this.shield = false;
    this.invuln = INVULN;
    this.spread = this.rapid = 0;
    this.dead = 0;
    this.score = this.kills = 0;
    this.wave = 0;
    this.bossAlive = false;
    this.enemies = [];
    this.shots = [];
    this.bombs = [];
    this.powers = [];
    this.sparks = [];
    this.nextWave();
    this.setState("play");
    this.loop();
  }

  pause() {
    if (this.state !== "play") return;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.clearKeys();
    this.setState("paused");
    this.draw();
  }

  resume() {
    if (this.state !== "paused") return;
    this.setState("play");
    this.loop();
  }

  quit() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.enemies = [];
    this.shots = [];
    this.bombs = [];
    this.powers = [];
    this.sparks = [];
    this.setState("title");
    this.draw();
  }

  private setState(s: SfState) {
    this.state = s;
    this.cb.onState(s);
  }

  private loop() {
    this.last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - this.last, 50) / 1000;
      this.last = now;
      this.time += dt;
      this.update(dt);
      this.draw();
      if (this.state === "play") this.raf = requestAnimationFrame(frame);
      else this.raf = 0;
    };
    this.raf = requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------------- waves

  private nextWave() {
    this.wave++;
    this.banner = 1.6;
    const boss = this.wave % 5 === 0;
    this.toSpawn = boss ? 4 + Math.floor(this.wave / 2) : Math.min(30, 6 + this.wave * 2);
    this.spawnCd = 1.4;
    if (boss) {
      this.spawnEnemy("boss");
      this.bossAlive = true;
    }
  }

  private pickKind(): Kind {
    const w = this.wave;
    const pool: [Kind, number][] = [["drifter", 5]];
    if (w >= 2) pool.push(["diver", 2 + w * 0.3]);
    if (w >= 3) pool.push(["spitter", 1.5 + w * 0.2]);
    if (w >= 4) pool.push(["brute", 0.8 + w * 0.1]);
    const total = pool.reduce((a, [, n]) => a + n, 0);
    let r = Math.random() * total;
    for (const [k, n] of pool) if ((r -= n) <= 0) return k;
    return "drifter";
  }

  private spawnEnemy(kind: Kind) {
    const s = this.sprites[kind === "boss" ? "boss0" : `${kind}0`];
    const w = this.wave;
    const hp = kind === "boss" ? STATS.boss.hp + w * 6 : STATS[kind].hp + (kind === "brute" ? Math.floor(w / 5) : 0);
    const x = rand(s.w / 2 + 4, W - s.w / 2 - 4);
    const e: Enemy = {
      kind,
      x,
      y: -s.h,
      vx: 0,
      vy: 0,
      hp,
      max: hp,
      t: 0,
      phase: rand(0, Math.PI * 2),
      baseX: x,
      fireAt: rand(1, 2.2),
      diving: false,
      flash: 0,
      w: s.w,
      h: s.h,
    };
    const sp = 1 + Math.min(1.2, w * 0.06);
    switch (kind) {
      case "drifter":
        e.vy = 20 * sp;
        break;
      case "diver":
        e.vy = 28 * sp;
        break;
      case "spitter":
        e.vy = 26;
        e.vx = (Math.random() < 0.5 ? -1 : 1) * 28 * sp;
        break;
      case "brute":
        e.vy = 11 * sp;
        break;
      case "boss":
        e.x = e.baseX = W / 2;
        e.vy = 16;
        e.fireAt = 2;
        break;
    }
    this.enemies.push(e);
  }

  // ------------------------------------------------------------------- update

  private get py() {
    return this.H - PLAYER_Y_OFF;
  }

  private update(dt: number) {
    if (this.state !== "play") return;
    const H = this.H;
    if (!this.reduced) for (const s of this.stars) s.y = (s.y + s.z * 26 * dt) % 400;
    this.banner = Math.max(0, this.banner - dt);

    // Player
    if (this.dead > 0) {
      this.dead -= dt;
      if (this.dead <= 0) {
        this.setState("over");
        this.cb.onEnd({ score: this.score, wave: this.wave, kills: this.kills });
        return;
      }
    } else {
      const sw = this.sprites.player.w;
      let dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      if (dir !== 0) this.target = null;
      else if (this.target != null) {
        const d = this.target - this.px;
        dir = Math.abs(d) < 1 ? 0 : clamp(d / 8, -1, 1);
        if (dir === 0) this.px = this.target;
      }
      this.px = clamp(this.px + dir * SHIP_SPEED * dt, sw / 2 + 1, W - sw / 2 - 1);
      this.invuln = Math.max(0, this.invuln - dt);
      this.spread = Math.max(0, this.spread - dt);
      this.rapid = Math.max(0, this.rapid - dt);
      this.fireCd -= dt;
      if ((this.keys.fire || this.pointerDown) && this.fireCd <= 0) {
        this.fireCd = this.rapid > 0 ? RAPID_GAP : FIRE_GAP;
        const y = this.py - 4;
        this.shots.push({ x: this.px, y, vx: 0, vy: -BULLET_SPEED });
        if (this.spread > 0) {
          this.shots.push({ x: this.px - 2, y, vx: -45, vy: -BULLET_SPEED });
          this.shots.push({ x: this.px + 2, y, vx: 45, vy: -BULLET_SPEED });
        }
      }
    }

    // Spawning
    if (this.toSpawn > 0) {
      this.spawnCd -= dt;
      if (this.spawnCd <= 0) {
        this.spawnEnemy(this.pickKind());
        this.toSpawn--;
        this.spawnCd = Math.max(0.35, 1.15 - this.wave * 0.06) * rand(0.7, 1.3) * (this.bossAlive ? 2.2 : 1);
      }
    } else if (!this.enemies.length && this.dead <= 0) {
      this.nextWave();
    }

    // Enemies
    for (const e of this.enemies) {
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      switch (e.kind) {
        case "drifter":
          e.y += e.vy * dt;
          e.x = clamp(e.baseX + Math.sin(e.t * 2 + e.phase) * 14, e.w / 2, W - e.w / 2);
          break;
        case "diver":
          if (!e.diving && e.y > H * 0.28) {
            e.diving = true;
            const dx = this.px - e.x;
            const dy = this.py - e.y;
            const len = Math.hypot(dx, dy) || 1;
            const sp = 85 + Math.min(60, this.wave * 4);
            e.vx = (dx / len) * sp;
            e.vy = Math.max(40, (dy / len) * sp);
          }
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.x < e.w / 2 || e.x > W - e.w / 2) e.vx = -e.vx;
          break;
        case "spitter": {
          const hold = 10 + e.phase;
          if (e.t < hold) {
            const stopY = 16 + (e.phase / (Math.PI * 2)) * H * 0.25;
            e.y = Math.min(stopY, e.y + e.vy * dt);
          } else e.y += 18 * dt;
          e.x += e.vx * dt;
          if (e.x < e.w / 2 || e.x > W - e.w / 2) {
            e.vx = -e.vx;
            e.x = clamp(e.x, e.w / 2, W - e.w / 2);
          }
          e.fireAt -= dt;
          if (e.fireAt <= 0 && e.y > 0) {
            e.fireAt = rand(1.4, 2.6) / (1 + this.wave * 0.04);
            const dx = this.px - e.x;
            this.bombs.push({ x: e.x, y: e.y + e.h / 2, vx: clamp(dx * 0.35, -35, 35), vy: 62 + this.wave * 2 });
          }
          break;
        }
        case "brute":
          e.y += e.vy * dt;
          e.x = clamp(e.baseX + Math.sin(e.t * 0.8 + e.phase) * 8, e.w / 2, W - e.w / 2);
          break;
        case "boss": {
          e.y = Math.min(24, e.y + e.vy * dt);
          e.x = W / 2 + Math.sin(e.t * 0.7) * (W / 2 - e.w / 2 - 4);
          e.fireAt -= dt;
          if (e.fireAt <= 0 && e.y >= 10) {
            const rage = e.hp < e.max / 2;
            e.fireAt = rage ? 1 : 1.5;
            const n = rage ? 5 : 3;
            for (let i = 0; i < n; i++) {
              const a = (i - (n - 1) / 2) * 0.32;
              this.bombs.push({ x: e.x, y: e.y + e.h / 2, vx: Math.sin(a) * 60, vy: Math.cos(a) * 60 });
            }
          }
          break;
        }
      }
    }

    // Bullets
    for (const b of this.shots) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for (const b of this.bombs) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for (const p of this.powers) p.y += 30 * dt;
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }

    // Shots vs enemies
    for (const b of this.shots) {
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.abs(b.x - e.x) <= e.w / 2 && Math.abs(b.y - e.y) <= e.h / 2 + 2) {
          b.y = -999;
          e.hp--;
          e.flash = 0.08;
          if (e.hp <= 0) this.kill(e);
          break;
        }
      }
    }

    // Player collisions
    if (this.dead <= 0) {
      const pw = this.sprites.player.w / 2 - 1;
      const ph = this.sprites.player.h / 2 - 1;
      const py = this.py;
      for (const b of this.bombs) {
        if (Math.abs(b.x - this.px) <= pw && Math.abs(b.y - py) <= ph) {
          b.y = H + 999;
          this.hurt();
        }
      }
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        if (Math.abs(e.x - this.px) <= e.w / 2 + pw - 1 && Math.abs(e.y - py) <= e.h / 2 + ph - 1) {
          if (e.kind === "boss") this.hurt();
          else {
            e.hp = 0;
            this.boom(e.x, e.y, STATS[e.kind].color, 10);
            this.hurt();
          }
        }
      }
      for (const p of this.powers) {
        if (Math.abs(p.x - this.px) <= pw + 3 && Math.abs(p.y - py) <= ph + 3) {
          p.y = H + 999;
          this.collect(p.kind);
        }
      }
    }

    // Cleanup
    this.shots = this.shots.filter((b) => b.y > -6 && b.x > -6 && b.x < W + 6);
    this.bombs = this.bombs.filter((b) => b.y < H + 6 && b.x > -6 && b.x < W + 6);
    this.powers = this.powers.filter((p) => p.y < H + 6);
    this.sparks = this.sparks.filter((s) => s.life > 0);
    this.enemies = this.enemies.filter((e) => e.hp > 0 && e.y < H + e.h);
    if (this.bossAlive && !this.enemies.some((e) => e.kind === "boss")) this.bossAlive = false;
  }

  private kill(e: Enemy) {
    this.score += STATS[e.kind].pts * (e.kind === "boss" ? 1 : 1 + Math.floor(this.wave / 5) * 0.5);
    this.score = Math.round(this.score);
    this.kills++;
    this.boom(e.x, e.y, STATS[e.kind].color, e.kind === "boss" ? 40 : 12);
    if (e.kind === "boss") this.powers.push({ x: e.x, y: e.y, kind: "L" });
    else if (Math.random() < 0.08) {
      const r = Math.random();
      this.powers.push({ x: e.x, y: e.y, kind: r < 0.4 ? "W" : r < 0.75 ? "R" : r < 0.93 ? "S" : "L" });
    }
  }

  private hurt() {
    if (this.invuln > 0 || this.dead > 0) return;
    if (this.shield) {
      this.shield = false;
      this.invuln = 1;
      this.boom(this.px, this.py, COL.player, 8);
      return;
    }
    this.lives--;
    this.spread = this.rapid = 0;
    this.boom(this.px, this.py, COL.player, 22);
    if (this.lives <= 0) {
      this.dead = 1.2;
      this.pointerDown = false;
    } else this.invuln = INVULN;
  }

  private collect(k: Power["kind"]) {
    if (k === "W") this.spread = POWER_TIME;
    if (k === "R") this.rapid = POWER_TIME;
    if (k === "S") this.shield = true;
    if (k === "L") this.lives = Math.min(5, this.lives + 1);
    this.score += 50;
  }

  private boom(x: number, y: number, color: string, n: number) {
    if (this.reduced) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = this.reduced ? 0 : rand(20, 70);
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.25, 0.6), color });
    }
  }

  // ------------------------------------------------------------------- input

  private toWorldX(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
  }

  private onPointerMove = (e: PointerEvent) => {
    if (this.state !== "play") return;
    if (e.pointerType === "mouse" || this.pointerDown) this.target = this.toWorldX(e);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.state !== "play") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.pointerDown = true;
    this.target = this.toWorldX(e);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  private onPointerUp = () => {
    this.pointerDown = false;
  };

  private onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType === "mouse") this.target = null;
  };

  private onContext = (e: Event) => {
    if (this.state === "play") e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key;
    if (this.state === "play") {
      if (k === "ArrowLeft" || k === "a" || k === "A") this.keys.left = true;
      else if (k === "ArrowRight" || k === "d" || k === "D") this.keys.right = true;
      else if (k === " " || k === "ArrowUp" || k === "w" || k === "W") this.keys.fire = true;
      else if (k === "p" || k === "P" || k === "Escape") this.pause();
      else return;
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") this.keys.left = false;
    else if (k === "ArrowRight" || k === "d" || k === "D") this.keys.right = false;
    else if (k === " " || k === "ArrowUp" || k === "w" || k === "W") this.keys.fire = false;
  };

  private clearKeys = () => {
    this.keys = { left: false, right: false, fire: false };
    this.pointerDown = false;
  };

  // ------------------------------------------------------------------- render

  private sprite(name: string, x: number, y: number, alpha = 1) {
    const s = this.sprites[name];
    if (!s) return;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(s.c, Math.round(x - s.w / 2), Math.round(y - s.h / 2));
    this.ctx.globalAlpha = 1;
  }

  draw() {
    const { ctx, scale, dpr, H } = this;
    const k = scale * dpr;
    if (!k) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#050506";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = false;

    // Stars
    for (const s of this.stars) {
      const y = (s.y / 400) * H;
      ctx.fillStyle = s.z > 0.75 ? "#8a8a84" : "#3a3a37";
      ctx.fillRect(Math.round(s.x), Math.round(y), 1, s.z > 0.9 ? 2 : 1);
    }

    if (this.state === "title") {
      // Attract screen: a few idle aliens.
      const t = performance.now() / 1000;
      const f = Math.floor(t * 2) % 2;
      this.sprite(`drifter${f}`, W * 0.25, H * 0.3);
      this.sprite(`spitter${f}`, W * 0.5, H * 0.22);
      this.sprite(`diver${f}`, W * 0.75, H * 0.3);
      this.sprite("player", W / 2, this.py);
      return;
    }

    const frame = Math.floor(this.time * 3) % 2;
    for (const e of this.enemies) {
      const name = `${e.kind}${frame}`;
      this.sprite(name, e.x, e.y, e.flash > 0 ? 0.35 : 1);
      if (e.kind === "boss" || (e.kind === "brute" && e.hp < e.max)) {
        const bw = e.kind === "boss" ? 60 : e.w;
        const bx = e.kind === "boss" ? W / 2 - 30 : e.x - e.w / 2;
        const by = e.kind === "boss" ? 4 : e.y - e.h / 2 - 3;
        ctx.fillStyle = COL.dim;
        ctx.fillRect(bx, by, bw, 1);
        ctx.fillStyle = STATS[e.kind].color;
        ctx.fillRect(bx, by, Math.max(0, (e.hp / e.max) * bw), 1);
      }
    }

    ctx.fillStyle = COL.shot;
    for (const b of this.shots) ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 3);
    ctx.fillStyle = COL.enemyShot;
    for (const b of this.bombs) ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);
    for (const p of this.powers) {
      const blink = Math.floor(this.time * 6) % 2 === 0;
      this.sprite(`pow${p.kind}`, p.x, p.y, blink ? 1 : 0.6);
    }
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.min(1, s.life * 3);
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    ctx.globalAlpha = 1;

    // Player
    if (this.dead <= 0) {
      const blink = this.invuln > 0 && Math.floor(this.invuln * 10) % 2 === 0;
      if (!blink) this.sprite("player", this.px, this.py);
      if (this.shield) {
        ctx.strokeStyle = COL.player;
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1 / k;
        ctx.beginPath();
        ctx.arc(this.px, this.py, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // HUD
    ctx.font = `6px ui-monospace, monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = COL.text;
    ctx.textAlign = "left";
    ctx.fillText(String(this.score).padStart(6, "0"), 3, 3);
    ctx.textAlign = "right";
    ctx.fillText(`W${this.wave}`, W - 3, 3);
    for (let i = 0; i < this.lives; i++) this.sprite("life", 5 + i * 5, H - 4);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    const tags = [this.spread > 0 ? "3WAY" : "", this.rapid > 0 ? "RAPID" : "", this.shield ? "SHLD" : ""]
      .filter(Boolean)
      .join(" ");
    if (tags) {
      ctx.fillStyle = COL.player;
      ctx.fillText(tags, W - 3, H - 2);
    }
    if (this.banner > 0) {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = COL.text;
      ctx.globalAlpha = Math.min(1, this.banner);
      ctx.font = `10px ui-monospace, monospace`;
      ctx.fillText(this.wave % 5 === 0 ? `WAVE ${this.wave} / BOSS` : `WAVE ${this.wave}`, W / 2, H * 0.45);
      ctx.globalAlpha = 1;
    }
  }

  /** Title attract animation (cheap; only while the title screen is visible). */
  idle() {
    if (this.state !== "title" || this.raf) return () => {};
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (this.state !== "title") return;
      const dt = Math.min(now - last, 50) / 1000;
      last = now;
      if (!this.reduced) for (const s of this.stars) s.y = (s.y + s.z * 26 * dt) % 400;
      this.draw();
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }
}
