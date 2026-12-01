"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

// Physics
const SPRING = 0.07;
const DAMPING = 0.82;
const REPEL_RADIUS = 100;
const WELL_RADIUS = 280;
const HOLD_MS = 220;
const WAVE_MS = 900;
const WAVE_SPEED = 1.1;

// Globe body
const LAT = 10;
const LON = 22;
const SQUASH = 0.93; // a little chubby

// Face (sphere angles; θ = longitude, 0 faces the viewer; φ = latitude, + is up)
const EYE_TH = 0.4;
const EYE_PH = 0.04;
const EYE_W = 0.24;
const EYE_H = 0.29;
const EYE_N = 18;
const IRIS_R = 0.15;
const IRIS_N = 12;
const MOUTH_N = 13;
const MOUTH_PH = -0.3;
const EAR_N = 9;

type Mood = "curious" | "happy" | "surprised" | "dizzy" | "sleepy";
type Wave = { x: number; y: number; born: number };

/**
 * A small cute creature: a wireframe globe that actually turns in 3D to face
 * the pointer, with big shiny eyes, cat ears, blush and a "w" mouth.
 * Moods: curious, happy (pointer close), surprised (click → shockwave),
 * dizzy (after press-and-hold gravity well), sleepy (ignored for a while).
 */
export function GraphCreature({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = getPrefersReducedMotion();
    const rootStyle = getComputedStyle(document.documentElement);
    const ink = rootStyle.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const signal = rootStyle.getPropertyValue("--signal").trim() || "#5ec8c5";
    const bg = rootStyle.getPropertyValue("--background").trim() || "#050505";
    const mono = rootStyle.getPropertyValue("--font-system").trim() || "monospace";

    // ── Node table: each node has sphere angles (th, ph) and a radius (r) ──
    const th: number[] = [];
    const ph: number[] = [];
    const rad: number[] = [];
    const edges: number[] = [];
    const add = (t: number, p: number, r = 1) => {
      th.push(t);
      ph.push(p);
      rad.push(r);
      return th.length - 1;
    };

    // Globe: latitude rings × longitude meridians, plus poles.
    const top = add(0, Math.PI / 2);
    const grid: number[][] = [];
    for (let k = 1; k < LAT; k++) {
      const row: number[] = [];
      for (let j = 0; j < LON; j++) row.push(add((j / LON) * Math.PI * 2, Math.PI / 2 - (k / LAT) * Math.PI));
      grid.push(row);
    }
    const bottom = add(0, -Math.PI / 2);
    for (let k = 0; k < grid.length; k++) {
      for (let j = 0; j < LON; j++) {
        edges.push(grid[k][j], grid[k][(j + 1) % LON]);
        if (k + 1 < grid.length) edges.push(grid[k][j], grid[k + 1][j]);
      }
    }
    for (let j = 0; j < LON; j += 2) {
      edges.push(top, grid[0][j]);
      edges.push(bottom, grid[grid.length - 1][j]);
    }
    const BODY = th.length;

    const ring = (n: number, closed = true) => {
      const start = th.length;
      for (let k = 0; k < n; k++) add(0, 0, 1.01);
      for (let k = 0; k < n - (closed ? 0 : 1); k++) edges.push(start + k, start + ((k + 1) % n));
      return start;
    };
    const eyes = [ring(EYE_N), ring(EYE_N)];
    const irises = [ring(IRIS_N), ring(IRIS_N)];
    const mouth = ring(MOUTH_N, false);
    const ears = [ring(EAR_N, false), ring(EAR_N, false)];
    const FEATURES = th.length;
    const total = th.length;

    const x = new Float32Array(total);
    const y = new Float32Array(total);
    const vx = new Float32Array(total);
    const vy = new Float32Array(total);
    const hx = new Float32Array(total); // projected home
    const hy = new Float32Array(total);
    const hz = new Float32Array(total); // depth (+ toward viewer)
    const hot = new Uint8Array(total);
    const tether = new Int32Array(14);

    let width = 0;
    let height = 0;
    let cx = 0;
    let cy = 0;
    let R = 100;
    let placed = false;
    let yaw = 0;
    let pitch = 0;

    let mood: Mood = "curious";
    let moodUntil = 0;
    let joy = 0.3; // 0 neutral → 1 delighted
    let surprise = 0;
    let lid = 1;
    let blinkStart = -1;
    let nextBlink = 2000;
    let earTwitch = 0;
    let nextTwitch = 3000;
    let lastActivity = 0;
    const look = { x: 0, y: 0 };

    const pointer = { x: -9999, y: -9999, speed: 0, active: false, down: false, downAt: 0 };
    const waves: Wave[] = [];

    /** Place the face nodes on the sphere for the current expression. */
    const shapeFace = (t: number) => {
      const squint = mood === "happy" ? 0.55 : 1;
      const open = Math.max(0.06, lid * squint * (1 + surprise * 0.2));
      const wide = 1 + surprise * 0.15;
      eyes.forEach((start, e) => {
        const side = e === 0 ? -1 : 1;
        for (let k = 0; k < EYE_N; k++) {
          const a = (k / EYE_N) * Math.PI * 2;
          th[start + k] = side * EYE_TH + Math.cos(a) * EYE_W * wide;
          // happy eyes curve up into a smile shape (^ ^)
          const arch = mood === "happy" ? Math.cos(a) ** 2 * 0.05 : 0;
          ph[start + k] = EYE_PH + Math.sin(a) * EYE_H * open + arch;
        }
      });
      const dizzy = mood === "dizzy";
      irises.forEach((start, e) => {
        const side = e === 0 ? -1 : 1;
        const ox = dizzy ? Math.cos(t * 8 + side) * 0.08 : look.x * 0.09;
        const oy = dizzy ? Math.sin(t * 8 + side) * 0.08 : -look.y * 0.08;
        const r = IRIS_R * (1 - surprise * 0.35);
        for (let k = 0; k < IRIS_N; k++) {
          const a = (k / IRIS_N) * Math.PI * 2;
          th[start + k] = side * EYE_TH + ox + Math.cos(a) * r;
          ph[start + k] = EYE_PH - 0.03 + oy * open + Math.sin(a) * r * Math.min(1, open * 1.3);
        }
      });
      for (let k = 0; k < MOUTH_N; k++) {
        const s = k / (MOUTH_N - 1);
        const u = s * 2 - 1; // -1..1
        // "w": two little bumps; joy deepens them. Surprise blends into an "o".
        const w = MOUTH_PH - Math.abs(Math.sin(u * Math.PI)) * (0.03 + joy * 0.05);
        const flat = mood === "sleepy" ? 0.3 : 1;
        const a = s * Math.PI * 2;
        const wob = dizzy ? Math.sin(t * 10 + s * 9) * 0.025 : 0;
        const mx = u * 0.15 * flat;
        const my = w + wob;
        const ox = Math.cos(a) * 0.06;
        const oy = MOUTH_PH - 0.02 + Math.sin(a) * 0.07;
        th[mouth + k] = mx + (ox - mx) * surprise;
        ph[mouth + k] = my + (oy - my) * surprise;
      }
      // Cat ears: base on the sphere, tip lifted off it.
      ears.forEach((start, e) => {
        const side = e === 0 ? -1 : 1;
        const twitch = e === 1 ? earTwitch : 0;
        const b1 = [side * 0.22, 0.86];
        const b2 = [side * 0.78, 0.5];
        const tip = [side * (0.62 + twitch * 0.08), 0.98 - twitch * 0.05];
        const pts = [b1, tip, b2];
        for (let k = 0; k < EAR_N; k++) {
          const s = (k / (EAR_N - 1)) * 2;
          const seg = Math.min(1, Math.floor(s));
          const f = s - seg;
          const A = pts[seg];
          const B = pts[seg + 1];
          th[start + k] = A[0] + (B[0] - A[0]) * f;
          ph[start + k] = A[1] + (B[1] - A[1]) * f;
          const lift = seg === 0 ? f : 1 - f;
          rad[start + k] = 1 + lift * 0.42;
        }
      });
    };

    /** Rotate the sphere and project every node to the screen (home positions). */
    const project = (t: number) => {
      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const breathe = 1 + Math.sin(t * 1.6) * 0.012;
      const bob = Math.sin(t * 1.3) * 5;
      for (let i = 0; i < total; i++) {
        const r = rad[i] * breathe;
        const c = Math.cos(ph[i]);
        let px = c * Math.sin(th[i]) * r;
        let py = -Math.sin(ph[i]) * r * SQUASH;
        let pz = c * Math.cos(th[i]) * r;
        const x1 = px * cyw + pz * syw;
        const z1 = -px * syw + pz * cyw;
        px = x1;
        pz = z1;
        const y2 = py * cp - pz * sp;
        const z2 = py * sp + pz * cp;
        py = y2;
        pz = z2;
        const s = 1 + pz * 0.08;
        hx[i] = cx + px * R * s;
        hy[i] = cy + py * R * s + bob;
        hz[i] = pz;
      }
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
      R = narrow ? Math.min(width * 0.3, height * 0.2) : Math.min(height * 0.3, width * 0.17);
      cx = narrow ? width * 0.55 : width * 0.72;
      cy = narrow ? height * 0.66 : height * 0.54;
      shapeFace(0);
      project(0);
      if (!placed) {
        for (let i = 0; i < total; i++) {
          if (reduced) {
            x[i] = hx[i];
            y[i] = hy[i];
          } else {
            const a = (i * 2.399) % (Math.PI * 2);
            const r = 120 + ((i * 7919) % 500);
            x[i] = hx[i] + Math.cos(a) * r;
            y[i] = hy[i] + Math.sin(a) * r;
          }
        }
        placed = true;
      }
    };

    const setMood = (m: Mood, ms: number, now: number) => {
      mood = m;
      moodUntil = now + ms;
    };

    // ── Input ──
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top, r] as const;
    };
    const onMove = (e: PointerEvent) => {
      const [px, py, r] = local(e);
      pointer.speed = Math.min(60, Math.hypot(px - pointer.x, py - pointer.y));
      pointer.x = px;
      pointer.y = py;
      pointer.active = px >= 0 && py >= 0 && px <= r.width && py <= r.height;
      lastActivity = performance.now();
    };
    const onLeave = () => {
      pointer.active = false;
      pointer.down = false;
    };
    const onDown = (e: PointerEvent) => {
      const [px, py, r] = local(e);
      if (px < 0 || py < 0 || px > r.width || py > r.height) return;
      if ((e.target as HTMLElement | null)?.closest("a, button, [data-wire-char]")) return;
      const now = performance.now();
      waves.push({ x: px, y: py, born: now });
      if (waves.length > 4) waves.shift();
      setMood("surprised", 900, now);
      lastActivity = now;
      if (e.pointerType === "mouse") {
        pointer.down = true;
        pointer.downAt = now;
      }
    };
    const onUp = () => {
      const now = performance.now();
      if (pointer.down && now - pointer.downAt > HOLD_MS) setMood("dizzy", 2000, now);
      pointer.down = false;
    };

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf && !reduced) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);

    // ── Draw ──
    const strokeEdges = (from: number, to: number, pick: (a: number, b: number) => boolean) => {
      ctx.beginPath();
      for (let e = 0; e < edges.length; e += 2) {
        const a = edges[e];
        const b = edges[e + 1];
        if (a < from || a >= to || !pick(a, b)) continue;
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
      }
      ctx.stroke();
    };
    const fillRing = (start: number, n: number) => {
      ctx.beginPath();
      ctx.moveTo(x[start], y[start]);
      for (let k = 1; k < n; k++) ctx.lineTo(x[start + k], y[start + k]);
      ctx.closePath();
      ctx.fill();
    };
    const centre = (start: number, n: number) => {
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < n; k++) {
        sx += x[start + k];
        sy += y[start + k];
      }
      return [sx / n, sy / n] as const;
    };

    const draw = (now: number, tetherCount: number) => {
      ctx.clearRect(0, 0, width, height);
      const t = now * 0.001;

      // Globe: back half faint, front half crisp.
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.07;
      strokeEdges(0, BODY, (a, b) => hz[a] + hz[b] < 0 && hot[a] + hot[b] === 0);
      ctx.globalAlpha = 0.26;
      strokeEdges(0, BODY, (a, b) => hz[a] + hz[b] >= 0 && hot[a] + hot[b] === 0);
      ctx.strokeStyle = signal;
      ctx.globalAlpha = 0.55;
      strokeEdges(0, total, (a, b) => (hot[a] === 1 || hot[b] === 1) && (x[a] - x[b]) ** 2 + (y[a] - y[b]) ** 2 < 6400);

      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      for (let i = 0; i < BODY; i++) {
        if (hot[i] || hz[i] < 0) continue;
        const s = 1.2 + hz[i] * 1.2;
        ctx.rect(x[i] - s / 2, y[i] - s / 2, s, s);
      }
      ctx.fill();

      // Ears (behind the face, in front of the globe).
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.85;
      for (const start of ears) strokeEdges(start, start + EAR_N, () => true);

      // Blush when happy.
      if (joy > 0.35 && hz[eyes[0]] > -0.2) {
        ctx.fillStyle = signal;
        ctx.globalAlpha = (joy - 0.35) * 0.9;
        for (const start of eyes) {
          const [ex, ey] = centre(start, EYE_N);
          for (let k = 0; k < 5; k++) {
            ctx.beginPath();
            ctx.arc(ex + (k - 2) * R * 0.045, ey + R * 0.34 + (k % 2) * 3, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Eyes: outline, filled iris, sparkle.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.95;
      for (const start of eyes) strokeEdges(start, start + EYE_N, () => true);
      for (const start of irises) {
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.92;
        fillRing(start, IRIS_N);
        if (lid > 0.35 && mood !== "happy") {
          const [ix, iy] = centre(start, IRIS_N);
          const r = R * IRIS_R * 0.32;
          ctx.fillStyle = bg;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(ix - r * 0.8, iy - r * 0.9, r, 0, Math.PI * 2);
          ctx.arc(ix + r * 0.9, iy + r * 0.6, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Lids: when blinking/sleepy, cover the top of each eye with background.
      if (lid < 0.98) {
        for (const start of eyes) {
          const [ex, ey] = centre(start, EYE_N);
          const half = R * EYE_H * 1.05;
          ctx.fillStyle = bg;
          ctx.globalAlpha = 1;
          ctx.fillRect(ex - R * EYE_W * 1.3, ey - half * 1.4, R * EYE_W * 2.6, half * 1.4 * (1 - lid) + 1);
          ctx.strokeStyle = ink;
          ctx.globalAlpha = 0.9;
          ctx.beginPath();
          const ly = ey - half * 1.4 + half * 1.4 * (1 - lid);
          ctx.moveTo(ex - R * EYE_W * 1.05, ly);
          ctx.quadraticCurveTo(ex, ly + 4, ex + R * EYE_W * 1.05, ly);
          ctx.stroke();
        }
      }

      // Mouth.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.95;
      strokeEdges(mouth, mouth + MOUTH_N, () => true);

      // Sleepy z's.
      if (mood === "sleepy") {
        ctx.fillStyle = ink;
        ctx.font = `12px ${mono}`;
        for (let k = 0; k < 3; k++) {
          const p = (t * 0.5 + k / 3) % 1;
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
          ctx.fillText("z", cx + R * (0.7 + p * 0.5), cy - R * (0.9 + p * 0.6));
        }
      }

      if (pointer.active) {
        ctx.strokeStyle = signal;
        ctx.lineWidth = 0.6;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        for (let k = 0; k < tetherCount; k++) {
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(x[tether[k]], y[tether[k]]);
        }
        ctx.stroke();
        const holding = pointer.down && now - pointer.downAt > HOLD_MS;
        ctx.globalAlpha = holding ? 0.4 : 0.12;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, holding ? WELL_RADIUS : REPEL_RADIUS, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const w of waves) {
        const age = now - w.born;
        if (age > WAVE_MS) continue;
        ctx.strokeStyle = signal;
        ctx.globalAlpha = 0.5 * (1 - age / WAVE_MS);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(w.x, w.y, age * WAVE_SPEED, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.globalAlpha = 0.55;
      ctx.fillStyle = ink;
      ctx.font = `10px ${mono}`;
      ctx.fillText(`// mood: ${mood}`, cx - R * 0.45, cy + R * 1.35);
      ctx.globalAlpha = 1;
    };

    // ── Loop ──
    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const t = now * 0.001;

      const dist = pointer.active ? Math.hypot(pointer.x - cx, pointer.y - cy) : Infinity;
      if (now > moodUntil) {
        mood = dist < R * 1.6 ? "happy" : now - lastActivity > 6000 ? "sleepy" : "curious";
      }
      joy += ((mood === "happy" ? 1 : mood === "curious" ? 0.3 : 0) - joy) * 0.08;
      surprise += ((mood === "surprised" ? 1 : 0) - surprise) * 0.18;

      if (blinkStart < 0 && now > nextBlink) blinkStart = now;
      let blink = 1;
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / 170;
        blink = p < 1 ? Math.abs(1 - p * 2) : 1;
        if (p >= 1) {
          blinkStart = -1;
          nextBlink = now + 2000 + Math.random() * 3500;
        }
      }
      const lidTarget = mood === "sleepy" ? 0.3 : 1;
      lid += (lidTarget - lid) * 0.08;
      const lidNow = Math.min(lid, blink);

      if (now > nextTwitch) {
        earTwitch = 1;
        nextTwitch = now + 2500 + Math.random() * 4000;
      }
      earTwitch *= 0.88;

      // Head turns toward the pointer; eyes lead the head.
      const nx = pointer.active ? Math.max(-1, Math.min(1, (pointer.x - cx) / (width * 0.45))) : Math.sin(t * 0.4) * 0.35;
      const ny = pointer.active ? Math.max(-1, Math.min(1, (pointer.y - cy) / (height * 0.5))) : Math.cos(t * 0.33) * 0.2;
      const spin = mood === "dizzy" ? Math.sin(t * 6) * 0.35 : 0;
      yaw += (nx * 0.6 + spin - yaw) * 0.06;
      pitch += (ny * 0.35 - pitch) * 0.06;
      look.x += (nx - look.x) * 0.15;
      look.y += (ny - look.y) * 0.15;

      const saved = lid;
      lid = lidNow;
      shapeFace(t);
      lid = saved;
      project(t);

      const holding = pointer.down && now - pointer.downAt > HOLD_MS;
      const force = 1 + pointer.speed * 0.06;
      pointer.speed *= 0.9;
      for (let k = waves.length - 1; k >= 0; k--) if (now - waves[k].born > WAVE_MS) waves.splice(k, 1);

      let tetherCount = 0;
      const r2 = REPEL_RADIUS * REPEL_RADIUS;
      const ringIn = (REPEL_RADIUS * 0.95) ** 2;
      const ringOut = (REPEL_RADIUS * 1.8) ** 2;
      for (let i = 0; i < total; i++) {
        const k = i < BODY ? SPRING : SPRING * 2;
        let ax = (hx[i] - x[i]) * k;
        let ay = (hy[i] - y[i]) * k;
        if (pointer.active) {
          const dx = x[i] - pointer.x;
          const dy = y[i] - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (holding) {
            if (d2 < WELL_RADIUS * WELL_RADIUS && d2 > 1) {
              const d = Math.sqrt(d2);
              const f = (1 - d / WELL_RADIUS) * 2.4;
              ax -= (dx / d) * f + (dy / d) * 0.6;
              ay -= (dy / d) * f - (dx / d) * 0.6;
            }
          } else if (d2 < r2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const f = (1 - d / REPEL_RADIUS) ** 2 * 6 * force;
            ax += (dx / d) * f;
            ay += (dy / d) * f;
          } else if (i < BODY && hz[i] > 0 && d2 > ringIn && d2 < ringOut && tetherCount < tether.length) {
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
        hot[i] = i < FEATURES && (x[i] - hx[i]) ** 2 + (y[i] - hy[i]) ** 2 > 36 ? 1 : 0;
      }
      draw(now, tetherCount);
      raf = requestAnimationFrame(frame);
    };

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      if (reduced) {
        for (let i = 0; i < total; i++) {
          x[i] = hx[i];
          y[i] = hy[i];
        }
        draw(0, 0);
      }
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
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}
