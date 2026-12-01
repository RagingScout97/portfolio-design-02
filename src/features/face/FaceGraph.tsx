"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

type PortraitData = { aspect: number; points: number[] };

// Graph
const LINK_DIST = 0.024; // normalized: max neighbour distance for an edge
const LINKS_PER_POINT = 3;
// Physics
const SPRING = 0.045;
const DAMPING = 0.86;
const REPEL_RADIUS = 110;
const WELL_RADIUS = 300;
const HOLD_MS = 220;
// 3D panel: the face is a plane turned in space, steered by the pointer
const FOCAL = 1000;
const BASE_YAW = -0.38;
const BASE_PITCH = 0.06;
const ROLL = -0.07;
// Letter construction lines
const GUIDE_GROW_MS = 420;
const GUIDE_FADE_MS = 1800;
const MAX_BURSTS = 9;
const MAX_LABELS = 10;
// Shockwave
const WAVE_MS = 900;
const WAVE_SPEED = 1.1; // px per ms

type Line = { px: number; py: number; dx: number; dy: number; accent: boolean };
type Burst = { el: HTMLElement; lines: Line[]; born: number; released: number | null };
type Wave = { x: number; y: number; born: number };

/** Build graph edges once in normalized space (k nearest within LINK_DIST). */
function buildEdges(nx: Float32Array, ny: Float32Array): Uint16Array {
  const n = nx.length;
  const cell = LINK_DIST;
  const cols = Math.ceil(1 / cell) + 1;
  const grid = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const key = ((ny[i] / cell) | 0) * cols + ((nx[i] / cell) | 0);
    const bucket = grid.get(key);
    if (bucket) bucket.push(i);
    else grid.set(key, [i]);
  }
  const edges: number[] = [];
  const max2 = LINK_DIST * LINK_DIST;
  for (let i = 0; i < n; i++) {
    const cx = (nx[i] / cell) | 0;
    const cy = (ny[i] / cell) | 0;
    const near: [number, number][] = [];
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bucket = grid.get((cy + oy) * cols + (cx + ox));
        if (!bucket) continue;
        for (const j of bucket) {
          if (j <= i) continue;
          const d = (nx[j] - nx[i]) ** 2 + (ny[j] - ny[i]) ** 2;
          if (d < max2) near.push([d, j]);
        }
      }
    }
    near.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < Math.min(LINKS_PER_POINT, near.length); k++) {
      edges.push(i, near[k][1]);
    }
  }
  return Uint16Array.from(edges);
}

/** Rough drafting lines through a glyph box: stems, cap/base lines, diagonals. */
function linesForBox(x: number, y: number, w: number, h: number): Line[] {
  const jitter = () => (Math.random() - 0.5) * 0.09;
  const make = (px: number, py: number, angle: number, accent = false): Line => {
    const a = angle + jitter();
    return { px, py, dx: Math.cos(a), dy: Math.sin(a), accent };
  };
  const diag = Math.atan2(h, w);
  const lines = [
    make(x + w * 0.1, y + h / 2, Math.PI / 2),
    make(x + w * 0.9, y + h / 2, Math.PI / 2),
    make(x + w / 2, y + h * 0.1, 0),
    make(x + w / 2, y + h * 0.9, 0),
    make(x + w / 2, y + h / 2, -diag, true),
    make(x + w / 2, y + h / 2, diag),
  ];
  return lines;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * The hero's living layer: the portrait as a node graph on a turned 3D plane,
 * drafting lines that burst out of the name's letters, and a pointer that is
 * itself a node — it links in, repels, sends shockwaves (click) and pulls
 * the face into a gravity well (press and hold).
 * Canvas + typed arrays only — no React state in the loop.
 */
export function FaceGraph({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let disposed = false;
    let raf = 0;
    let cleanup = () => {};

    import("./portrait-points.json").then((mod) => {
      if (disposed) return;
      cleanup = start(canvas, ctx, (mod.default ?? mod) as PortraitData);
    });

    function start(
      canvas: HTMLCanvasElement,
      ctx: CanvasRenderingContext2D,
      data: PortraitData,
    ) {
      const reduced = getPrefersReducedMotion();
      const small = window.matchMedia("(max-width: 640px)").matches;
      const stride = small ? 2 : 1;

      const rootStyle = getComputedStyle(document.documentElement);
      const ink = rootStyle.getPropertyValue("--foreground").trim() || "#e8e8e3";
      const signal = rootStyle.getPropertyValue("--signal").trim() || "#5ec8c5";
      const mono = rootStyle.getPropertyValue("--font-system").trim() || "monospace";

      const src = data.points;
      const total = Math.floor(src.length / 3 / stride);
      const nx = new Float32Array(total);
      const ny = new Float32Array(total);
      const weight = new Float32Array(total);
      for (let i = 0; i < total; i++) {
        const s = i * stride * 3;
        nx[i] = src[s] / 1000;
        ny[i] = src[s + 1] / 1000;
        weight[i] = src[s + 2] / 100;
      }
      const edges = buildEdges(nx, ny);

      const bu = new Float32Array(total); // face-local coords (px), roll applied
      const bv = new Float32Array(total);
      const x = new Float32Array(total);
      const y = new Float32Array(total);
      const vx = new Float32Array(total);
      const vy = new Float32Array(total);
      const depth = new Float32Array(total);
      const phase = new Float32Array(total);
      const hot = new Uint8Array(total);
      const tether = new Int32Array(16);
      for (let i = 0; i < total; i++) phase[i] = Math.random() * Math.PI * 2;

      let width = 0;
      let height = 0;
      let fcx = 0;
      let fcy = 0;
      let placed = false;
      let yaw = BASE_YAW;
      let pitch = BASE_PITCH;

      const chars = Array.from(
        canvas.parentElement?.querySelectorAll<HTMLElement>("[data-hero-char]") ?? [],
      );
      const bursts: Burst[] = [];
      const waves: Wave[] = [];

      const pointer = {
        x: -9999,
        y: -9999,
        speed: 0,
        active: false,
        down: false,
        downAt: 0,
        overChar: null as HTMLElement | null,
      };

      // Projected home position of the last `project` call (no per-point allocation).
      let homeX = 0;
      let homeY = 0;
      const project = (i: number, cy: number, sy: number, cp: number, sp: number, t: number) => {
        const u = bu[i] + Math.sin(t * 0.8 + phase[i]) * 0.6;
        const v = bv[i] + Math.cos(t * 0.7 + phase[i]) * 0.6;
        const X = u * cy;
        const Z = u * sy;
        const Y = v * cp - Z * sp;
        const Z2 = v * sp + Z * cp;
        const s = FOCAL / (FOCAL + Z2);
        depth[i] = s;
        homeX = fcx + X * s;
        homeY = fcy + Y * s;
      };

      const layout = () => {
        const rect = canvas.getBoundingClientRect();
        width = rect.width;
        height = rect.height;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const narrow = width < 900;
        const faceH = narrow
          ? Math.min(height * 0.85, (width * 1.25) / data.aspect)
          : height * 1.08;
        const faceW = faceH * data.aspect;
        fcx = narrow ? width * 0.5 : width * 0.7;
        fcy = narrow ? height * 0.6 : height * 0.56;
        const cr = Math.cos(ROLL);
        const sr = Math.sin(ROLL);
        for (let i = 0; i < total; i++) {
          const u = (nx[i] - 0.5) * faceW;
          const v = (ny[i] - 0.5) * faceH;
          bu[i] = u * cr - v * sr;
          bv[i] = u * sr + v * cr;
        }
        if (!placed) {
          const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
          for (let i = 0; i < total; i++) {
            project(i, cy, sy, cp, sp, 0);
            if (reduced) {
              x[i] = homeX;
              y[i] = homeY;
            } else {
              const a = Math.random() * Math.PI * 2;
              const r = 200 + Math.random() * Math.max(width, height) * 0.6;
              x[i] = homeX + Math.cos(a) * r;
              y[i] = homeY + Math.sin(a) * r;
            }
          }
          placed = true;
        }
      };

      // ── Input ──────────────────────────────────────────────
      const toLocal = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top, rect] as const;
      };

      const charAt = (cx: number, cy: number) => {
        for (const el of chars) {
          const r = el.getBoundingClientRect();
          if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return el;
        }
        return null;
      };

      const spawnBurst = (el: HTMLElement, now: number) => {
        const r = el.getBoundingClientRect();
        const c = canvas.getBoundingClientRect();
        bursts.push({
          el,
          lines: linesForBox(r.left - c.left, r.top - c.top, r.width, r.height),
          born: now,
          released: null,
        });
        el.dataset.wired = "1";
        if (bursts.length > MAX_BURSTS) {
          const old = bursts.shift();
          if (old && !bursts.some((b) => b.el === old.el)) delete old.el.dataset.wired;
        }
      };

      const onMove = (e: PointerEvent) => {
        const [px, py, rect] = toLocal(e);
        const inside = px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;
        pointer.speed = Math.min(60, Math.hypot(px - pointer.x, py - pointer.y));
        pointer.x = px;
        pointer.y = py;
        pointer.active = inside;

        const el = inside ? charAt(e.clientX, e.clientY) : null;
        if (el !== pointer.overChar) {
          const now = performance.now();
          for (const b of bursts) if (b.el === pointer.overChar && b.released === null) b.released = now;
          if (el) spawnBurst(el, now);
          pointer.overChar = el;
        }
      };
      const onLeave = () => {
        pointer.active = false;
        pointer.down = false;
        const now = performance.now();
        for (const b of bursts) if (b.released === null) b.released = now;
        pointer.overChar = null;
      };
      const onDown = (e: PointerEvent) => {
        const [px, py, rect] = toLocal(e);
        if (px < 0 || py < 0 || px > rect.width || py > rect.height) return;
        if ((e.target as HTMLElement | null)?.closest("a, button")) return;
        waves.push({ x: px, y: py, born: performance.now() });
        if (waves.length > 4) waves.shift();
        if (e.pointerType === "mouse") {
          pointer.down = true;
          pointer.downAt = performance.now();
        } else {
          // Touch: a tap on a letter wires it, briefly.
          const el = charAt(e.clientX, e.clientY);
          if (el) {
            const now = performance.now();
            spawnBurst(el, now);
            bursts[bursts.length - 1].released = now + 600;
          }
        }
      };
      const onUp = () => {
        pointer.down = false;
      };

      let visible = true;
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !raf && !reduced) raf = requestAnimationFrame(frame);
      });
      io.observe(canvas);

      // ── Draw ───────────────────────────────────────────────
      const lineAlpha = (b: Burst, now: number) => {
        if (b.released === null || now < b.released) return 1;
        return Math.max(0, 1 - (now - b.released) / GUIDE_FADE_MS);
      };

      const drawGuides = (now: number) => {
        const L = Math.hypot(width, height);
        const live: { l: Line; a: number; reach: number }[] = [];
        for (let k = bursts.length - 1; k >= 0; k--) {
          const b = bursts[k];
          const a = lineAlpha(b, now);
          if (a <= 0) {
            if (!bursts.some((o) => o !== b && o.el === b.el)) delete b.el.dataset.wired;
            bursts.splice(k, 1);
            continue;
          }
          const reach = easeOut(Math.min(1, (now - b.born) / GUIDE_GROW_MS)) * L;
          for (const l of b.lines) live.push({ l, a, reach });
        }
        if (!live.length) return;

        ctx.lineWidth = 0.75;
        for (const { l, a, reach } of live) {
          ctx.globalAlpha = (l.accent ? 0.7 : 0.38) * a;
          ctx.strokeStyle = l.accent ? signal : ink;
          ctx.beginPath();
          ctx.moveTo(l.px - l.dx * reach, l.py - l.dy * reach);
          ctx.lineTo(l.px + l.dx * reach, l.py + l.dy * reach);
          ctx.stroke();
        }

        // Where lines cut each other: mark it like a drafting table.
        ctx.font = `9px ${mono}`;
        const placedLabels: number[] = [];
        ctx.strokeStyle = signal;
        ctx.fillStyle = ink;
        for (let i = 0; i < live.length; i++) {
          for (let j = i + 1; j < live.length; j++) {
            const A = live[i];
            const B = live[j];
            const den = A.l.dx * B.l.dy - A.l.dy * B.l.dx;
            if (Math.abs(den) < 0.05) continue;
            const t = ((B.l.px - A.l.px) * B.l.dy - (B.l.py - A.l.py) * B.l.dx) / den;
            const s = ((B.l.px - A.l.px) * A.l.dy - (B.l.py - A.l.py) * A.l.dx) / den;
            if (Math.abs(t) > A.reach || Math.abs(s) > B.reach) continue;
            const ix = A.l.px + A.l.dx * t;
            const iy = A.l.py + A.l.dy * t;
            if (ix < 0 || iy < 0 || ix > width || iy > height) continue;
            const a = Math.min(A.a, B.a);
            ctx.globalAlpha = 0.8 * a;
            ctx.beginPath();
            ctx.arc(ix, iy, 2.6, 0, Math.PI * 2);
            ctx.stroke();
            if (
              placedLabels.length < MAX_LABELS * 2 &&
              Math.abs(t) > 40 &&
              Math.abs(s) > 40 &&
              !placedLabels.some((v, k) => k % 2 === 0 && Math.abs(v - ix) < 30 && Math.abs(placedLabels[k + 1] - iy) < 30)
            ) {
              ctx.globalAlpha = 0.55 * a;
              ctx.fillText(`${ix | 0},${iy | 0}`, ix + 5, iy - 5);
              placedLabels.push(ix, iy);
            }
          }
        }
        ctx.globalAlpha = 1;
      };

      const draw = (now: number, tetherCount: number) => {
        ctx.clearRect(0, 0, width, height);

        // Links: calm in ink, stretched ones glow in signal.
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = ink;
        ctx.globalAlpha = 0.11;
        ctx.beginPath();
        for (let e = 0; e < edges.length; e += 2) {
          const a = edges[e];
          const b = edges[e + 1];
          if (hot[a] || hot[b]) continue;
          ctx.moveTo(x[a], y[a]);
          ctx.lineTo(x[b], y[b]);
        }
        ctx.stroke();

        ctx.strokeStyle = signal;
        ctx.globalAlpha = 0.45;
        ctx.beginPath();
        for (let e = 0; e < edges.length; e += 2) {
          const a = edges[e];
          const b = edges[e + 1];
          if (!hot[a] && !hot[b]) continue;
          if ((x[a] - x[b]) ** 2 + (y[a] - y[b]) ** 2 > 6400) continue; // snapped
          ctx.moveTo(x[a], y[a]);
          ctx.lineTo(x[b], y[b]);
        }
        ctx.stroke();

        drawGuides(now);

        // Nodes: brighter for features and for the near side of the turned plane.
        ctx.fillStyle = ink;
        const buckets = [0.35, 0.6, 1.01];
        let lo = 0;
        for (const hi of buckets) {
          ctx.globalAlpha = 0.3 + hi * 0.6;
          ctx.beginPath();
          for (let i = 0; i < total; i++) {
            const w = weight[i];
            if (w < lo || w >= hi || hot[i]) continue;
            const s = (0.7 + w * 0.9) * depth[i] * depth[i];
            ctx.rect(x[i] - s / 2, y[i] - s / 2, s, s);
          }
          ctx.fill();
          lo = hi;
        }
        ctx.fillStyle = signal;
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        for (let i = 0; i < total; i++) {
          if (hot[i]) ctx.rect(x[i] - 0.9, y[i] - 0.9, 1.8, 1.8);
        }
        ctx.fill();

        // The pointer is a node too: it links into the graph.
        if (pointer.active) {
          ctx.strokeStyle = signal;
          ctx.lineWidth = 0.6;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          for (let k = 0; k < tetherCount; k++) {
            const i = tether[k];
            ctx.moveTo(pointer.x, pointer.y);
            ctx.lineTo(x[i], y[i]);
          }
          ctx.stroke();
          const holding = pointer.down && now - pointer.downAt > HOLD_MS;
          ctx.globalAlpha = holding ? 0.4 : 0.14;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, holding ? WELL_RADIUS : REPEL_RADIUS, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Shockwave rings.
        for (const w of waves) {
          const age = now - w.born;
          if (age > WAVE_MS) continue;
          ctx.strokeStyle = signal;
          ctx.globalAlpha = 0.5 * (1 - age / WAVE_MS);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(w.x, w.y, Math.max(0, age * WAVE_SPEED), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      };

      // ── Loop ───────────────────────────────────────────────
      const frame = (now: number) => {
        raf = 0;
        if (disposed || !visible) return;
        const t = now * 0.001;

        // Steer the plane toward the pointer; sway gently when idle.
        const targetYaw = pointer.active
          ? BASE_YAW + (pointer.x / width - 0.5) * 0.55
          : BASE_YAW + Math.sin(t * 0.35) * 0.08;
        const targetPitch = pointer.active
          ? BASE_PITCH - (pointer.y / height - 0.5) * 0.3
          : BASE_PITCH + Math.sin(t * 0.27) * 0.04;
        yaw += (targetYaw - yaw) * 0.04;
        pitch += (targetPitch - pitch) * 0.04;
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);

        const holding = pointer.down && now - pointer.downAt > HOLD_MS;
        const force = 1 + pointer.speed * 0.06;
        pointer.speed *= 0.9;
        for (let k = waves.length - 1; k >= 0; k--) if (now - waves[k].born > WAVE_MS) waves.splice(k, 1);

        let tetherCount = 0;
        const r2 = REPEL_RADIUS * REPEL_RADIUS;
        const ringIn = (REPEL_RADIUS * 0.95) ** 2;
        const ringOut = (REPEL_RADIUS * 1.7) ** 2;

        for (let i = 0; i < total; i++) {
          project(i, cy, sy, cp, sp, t);
          const hx = homeX;
          const hy = homeY;
          let ax = (hx - x[i]) * SPRING;
          let ay = (hy - y[i]) * SPRING;

          if (pointer.active) {
            const dx = x[i] - pointer.x;
            const dy = y[i] - pointer.y;
            const d2 = dx * dx + dy * dy;
            if (holding) {
              if (d2 < WELL_RADIUS * WELL_RADIUS && d2 > 1) {
                const d = Math.sqrt(d2);
                const f = (1 - d / WELL_RADIUS) * 2.4;
                ax -= (dx / d) * f + dy / d * 0.6; // inward with a swirl
                ay -= (dy / d) * f - dx / d * 0.6;
              }
            } else if (d2 < r2 && d2 > 0.01) {
              const d = Math.sqrt(d2);
              const f = (1 - d / REPEL_RADIUS) ** 2 * 7 * force;
              ax += (dx / d) * f;
              ay += (dy / d) * f;
            } else if (d2 > ringIn && d2 < ringOut && tetherCount < tether.length && (i & 3) === 0) {
              tether[tetherCount++] = i;
            }
          }

          for (const w of waves) {
            const radius = (now - w.born) * WAVE_SPEED;
            const dx = x[i] - w.x;
            const dy = y[i] - w.y;
            const d = Math.hypot(dx, dy) || 1;
            const band = Math.abs(d - radius);
            if (band < 36) {
              const f = (1 - band / 36) * 3.2 * (1 - (now - w.born) / WAVE_MS);
              ax += (dx / d) * f;
              ay += (dy / d) * f;
            }
          }

          vx[i] = (vx[i] + ax) * DAMPING;
          vy[i] = (vy[i] + ay) * DAMPING;
          x[i] += vx[i];
          y[i] += vy[i];
          hot[i] = (x[i] - hx) ** 2 + (y[i] - hy) ** 2 > 16 ? 1 : 0;
        }
        draw(now, tetherCount);
        raf = requestAnimationFrame(frame);
      };

      layout();
      const ro = new ResizeObserver(() => {
        layout();
        if (reduced) draw(0, 0);
      });
      ro.observe(canvas);

      if (reduced) {
        draw(0, 0);
      } else {
        window.addEventListener("pointermove", onMove, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointerup", onUp, { passive: true });
        document.addEventListener("pointerleave", onLeave);
        raf = requestAnimationFrame(frame);
      }

      return () => {
        ro.disconnect();
        io.disconnect();
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointerup", onUp);
        document.removeEventListener("pointerleave", onLeave);
        for (const el of chars) delete el.dataset.wired;
      };
    }

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      cleanup();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}
