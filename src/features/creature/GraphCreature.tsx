"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

import { EYE_H, EYE_W, IRIS_R, SQUASH, TAIL_N, buildAnatomy, shapeFace } from "./anatomy";
import { createBehavior, type Pose, type Region } from "./behavior";

// Physics
const SPRING = 0.07;
const DAMPING = 0.82;
const REPEL_RADIUS = 100;
const WELL_RADIUS = 280;
const HOLD_MS = 220;
const WAVE_MS = 900;
const WAVE_SPEED = 1.1;

type Wave = { x: number; y: number; born: number };

/**
 * The hero cat: a wireframe graph globe with a face, ears, whiskers and tail.
 * Behaviour lives in ./behavior (pet her, ignore her, poke her eye, boop her
 * nose, flick an ear, let her eat your cursor…); shape in ./anatomy.
 * This file runs the physics and draws. No React state in the loop.
 */
export function GraphCreature({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = getPrefersReducedMotion();
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const signal = css.getPropertyValue("--signal").trim() || "#5ec8c5";
    const bg = css.getPropertyValue("--background").trim() || "#050505";
    const mono = css.getPropertyValue("--font-system").trim() || "monospace";
    const hurtInk = css.getPropertyValue("--error").trim() || "#c45a3a";

    const A = buildAnatomy();
    const brain = createBehavior();
    const { total, edges, th, ph, rad } = A;

    const x = new Float32Array(total);
    const y = new Float32Array(total);
    const vx = new Float32Array(total);
    const vy = new Float32Array(total);
    const hx = new Float32Array(total);
    const hy = new Float32Array(total);
    const hz = new Float32Array(total);
    const hot = new Uint8Array(total);
    const touched = new Uint8Array(total); // frames left since a pointer/wave force hit this node
    const tether = new Int32Array(14);

    let width = 0;
    let height = 0;
    let cx = 0;
    let cy = 0;
    let R = 100;
    let placed = false;
    let yaw = 0;
    let pitch = 0;
    let cursorHidden = false;

    const pointer = { x: -9999, y: -9999, px: 0, speed: 0, vx: 0, active: false, down: false, downAt: 0 };
    const waves: Wave[] = [];

    /** Centroid of a run of nodes' home positions. */
    const centre = (start: number, n: number, ax = hx, ay = hy) => {
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < n; k++) {
        sx += ax[start + k];
        sy += ay[start + k];
      }
      return [sx / n, sy / n] as const;
    };

    /** Rotate, pose and project every node to its home position on screen. */
    const project = (pose: Pose, t: number) => {
      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const breathe = 1 + Math.sin(t * (pose.zzz ? 0.9 : 1.6)) * 0.012;
      const sx = 1 + pose.squish * 0.12;
      const sy = 1 - pose.squish * 0.15;
      const scale = R * (1 - pose.shrink - pose.recoil * 0.05);
      const jitter = (pose.purr > 0.2 ? pose.purr * 0.9 : 0) + pose.shake;
      const ox = cx + pose.leanX + (Math.random() - 0.5) * jitter;
      const oy = cy + Math.sin(t * 1.3) * 5 + pose.leanY - pose.recoil * R * 0.1 + (Math.random() - 0.5) * jitter;
      const cr = Math.cos(pose.roll);
      const sr = Math.sin(pose.roll);

      for (let i = 0; i < A.tail; i++) {
        const r = rad[i] * breathe;
        const c = Math.cos(ph[i]);
        const px0 = c * Math.sin(th[i]) * r;
        const py0 = -Math.sin(ph[i]) * r * SQUASH;
        const pz0 = c * Math.cos(th[i]) * r;
        const px1 = px0 * cyw + pz0 * syw;
        const pz1 = -px0 * syw + pz0 * cyw;
        const py2 = py0 * cp - pz1 * sp;
        const pz2 = py0 * sp + pz1 * cp;
        const s = 1 + pz2 * 0.08;
        const qx = px1 * sx * s;
        const qy = py2 * sy * s;
        hx[i] = ox + (qx * cr - qy * sr) * scale;
        hy[i] = oy + (qx * sr + qy * cr) * scale;
        hz[i] = pz2;
      }

      // Tail: a 2D chain from the lower right of the body.
      const up = pose.tail.up;
      const curl = pose.tail.curl;
      // Asleep (curl): drops down off her right side, tip hooks outward and up — a lazy J beside her.
      const base = lerp(0.25 - up * 0.75, 1.3, curl);
      const bend = lerp(-0.13 - up * 0.05, -0.24, curl);
      const seg = R * 0.085;
      let tx = ox + R * lerp(0.74, 0.62, curl) * sx;
      let ty = oy + R * lerp(0.48, 0.66, curl) * sy;
      for (let k = 0; k < TAIL_N; k++) {
        const ang = base + bend * k + pose.tail.swish * Math.sin(t * pose.tail.speed - k * 0.5) * (k / TAIL_N + 0.3);
        hx[A.tail + k] = tx;
        hy[A.tail + k] = ty;
        hz[A.tail + k] = -0.2;
        tx += Math.cos(ang) * seg;
        ty += Math.sin(ang) * seg;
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
      if (narrow) {
        // Stacked layout: the cat gets her own zone between the name line and the
        // headline (CSS reserves --cat-zone ≈ 2.95R below .hero-meta-name).
        R = Math.min(width * 0.24, 105);
        cx = width * 0.5;
        const name = canvas.parentElement?.querySelector(".hero-meta-name");
        const top = name ? name.getBoundingClientRect().bottom - rect.top : 90;
        cy = top + R * 1.45 + 8;
      } else {
        R = Math.min(height * 0.28, width * 0.16);
        cx = width * 0.7;
        cy = height * 0.54;
      }
    };

    // ── Input ──
    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top, r] as const;
    };
    const regionAt = (px: number, py: number): Region => {
      for (let e = 0; e < 2; e++) {
        const [ex, ey] = centre(A.eyes[e], A.sizes.eye);
        if (Math.hypot(px - ex, py - ey) < R * EYE_W * 1.15) return e === 0 ? "eye-0" : "eye-1";
      }
      const [nx, ny] = centre(A.nose, 3);
      const [mx, my] = centre(A.mouth, A.sizes.mouth);
      if (Math.hypot(px - nx, py - ny) < R * 0.12 || Math.hypot(px - mx, py - my) < R * 0.12) return "nose";
      for (let e = 0; e < 2; e++) {
        const tip = A.ears[e] + 4;
        if (Math.hypot(px - hx[tip], py - hy[tip]) < R * 0.28) return e === 0 ? "ear-0" : "ear-1";
      }
      return Math.hypot(px - cx, py - cy) < R ? "body" : "outside";
    };
    const onMove = (e: PointerEvent) => {
      const [px, py, r] = local(e);
      pointer.vx = px - pointer.x;
      pointer.speed = Math.min(60, Math.hypot(px - pointer.x, py - pointer.y));
      pointer.x = px;
      pointer.y = py;
      pointer.active = px >= 0 && py >= 0 && px <= r.width && py <= r.height;
    };
    const onLeave = () => {
      pointer.active = false;
      pointer.down = false;
    };
    const onDown = (e: PointerEvent) => {
      const [px, py, r] = local(e);
      if (px < 0 || py < 0 || px > r.width || py > r.height) return;
      if ((e.target as HTMLElement | null)?.closest("a, button, textarea")) return;
      const now = performance.now();
      const region = regionAt(px, py);
      brain.click(region, now);
      if (region === "outside") {
        waves.push({ x: px, y: py, born: now });
        if (waves.length > 4) waves.shift();
      }
      if (e.pointerType === "mouse" && (region === "outside" || region === "body")) {
        pointer.down = true;
        pointer.downAt = now;
      }
    };
    const onUp = () => {
      const now = performance.now();
      if (pointer.down && now - pointer.downAt > HOLD_MS) brain.released(now);
      pointer.down = false;
    };

    const setCursorHidden = (hide: boolean) => {
      if (hide === cursorHidden) return;
      cursorHidden = hide;
      document.documentElement.classList.toggle("cat-ate-cursor", hide);
    };

    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf && !reduced) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);

    // ── Draw ──
    const strokeRun = (start: number, n: number, closed: boolean) => {
      ctx.beginPath();
      ctx.moveTo(x[start], y[start]);
      for (let k = 1; k < n; k++) ctx.lineTo(x[start + k], y[start + k]);
      if (closed) ctx.closePath();
    };
    const arrow = (px: number, py: number, s: number, rot = 0) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.scale(s, s);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 17);
      ctx.lineTo(4.5, 12.5);
      ctx.lineTo(8, 19);
      ctx.lineTo(10.5, 18);
      ctx.lineTo(7, 11.5);
      ctx.lineTo(12.5, 11.5);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    };

    /** 1 when a run of nodes sits at home, 0 when scattered (fly-in, shockwave). */
    const settled = (start: number, n: number) => {
      let d = 0;
      for (let k = 0; k < n; k++) d += Math.abs(x[start + k] - hx[start + k]) + Math.abs(y[start + k] - hy[start + k]);
      return clamp01(1 - (d / n - 4) / 24);
    };

    const draw = (pose: Pose, now: number, tetherCount: number) => {
      ctx.clearRect(0, 0, width, height);
      const t = now * 0.001;
      const f = pose.face;

      // Tail (behind everything).
      const tailIn = settled(A.tail, TAIL_N);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.8 * tailIn;
      strokeRun(A.tail, TAIL_N, false);
      ctx.stroke();
      if (pose.bristle > 0.1) {
        // Puffed tail: fur spikes along it.
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 1; k < TAIL_N; k++) {
          const i = A.tail + k;
          const dx = x[i] - x[i - 1];
          const dy = y[i] - y[i - 1];
          const len = Math.hypot(dx, dy) || 1;
          const spike = pose.bristle * (5 + (k % 2) * 3);
          ctx.moveTo(x[i] - (dy / len) * spike, y[i] + (dx / len) * spike);
          ctx.lineTo(x[i] + (dy / len) * spike, y[i] - (dx / len) * spike);
        }
        ctx.stroke();
      }
      ctx.fillStyle = ink;
      ctx.beginPath();
      for (let k = 0; k < TAIL_N; k++) ctx.rect(x[A.tail + k] - 1.2, y[A.tail + k] - 1.2, 2.4, 2.4);
      ctx.fill();

      // Globe.
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = ink;
      for (const front of [false, true]) {
        ctx.globalAlpha = front ? 0.26 : 0.07;
        ctx.beginPath();
        for (let e = 0; e < edges.length; e += 2) {
          const a = edges[e];
          const b = edges[e + 1];
          if (a >= A.body || hot[a] + hot[b] > 0 || hz[a] + hz[b] >= 0 !== front) continue;
          ctx.moveTo(x[a], y[a]);
          ctx.lineTo(x[b], y[b]);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = signal;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      for (let e = 0; e < edges.length; e += 2) {
        const a = edges[e];
        const b = edges[e + 1];
        if (a >= A.body || hot[a] + hot[b] === 0) continue;
        if ((x[a] - x[b]) ** 2 + (y[a] - y[b]) ** 2 > 6400) continue;
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
      }
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      for (let i = 0; i < A.body; i++) {
        if (hot[i] || hz[i] < 0) continue;
        const s = 1.2 + hz[i] * 1.2;
        ctx.rect(x[i] - s / 2, y[i] - s / 2, s, s);
      }
      ctx.fill();

      // Purr: soft rings rolling off the body.
      if (pose.purr > 0.3) {
        ctx.strokeStyle = signal;
        ctx.lineWidth = 0.8;
        for (let k = 0; k < 3; k++) {
          const age = (t * 1.1 + k / 3) % 1;
          ctx.globalAlpha = (1 - age) * 0.3 * pose.purr;
          ctx.beginPath();
          ctx.ellipse(cx + pose.leanX, cy + pose.leanY, R * (1.05 + age * 0.3), R * SQUASH * (1.05 + age * 0.3), 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Ears + whiskers.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.85;
      for (const start of A.ears) {
        ctx.globalAlpha = 0.85 * settled(start, A.sizes.ear);
        strokeRun(start, A.sizes.ear, false);
        ctx.stroke();
      }
      ctx.lineWidth = 0.8;
      for (const start of A.whiskers) {
        ctx.globalAlpha = 0.7 * settled(start, A.sizes.whisker);
        strokeRun(start, A.sizes.whisker, false);
        ctx.stroke();
      }

      // Blush.
      if (pose.blush > 0.05) {
        ctx.fillStyle = signal;
        ctx.globalAlpha = pose.blush * 0.7;
        for (const start of A.eyes) {
          const [ex, ey] = centre(start, A.sizes.eye, x, y);
          for (let k = 0; k < 5; k++) {
            ctx.beginPath();
            ctx.arc(ex + (k - 2) * R * 0.045, ey + R * 0.36 + (k % 2) * 3, 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Eyes, irises, sparkles.
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.3;
      ctx.globalAlpha = 0.95;
      for (let e = 0; e < 2; e++) {
        const plainEye = Math.max(0, 1 - f.happy[e] - f.squeeze[e] - f.sleep);
        ctx.globalAlpha = 0.95 * settled(A.eyes[e], A.sizes.eye);
        strokeRun(A.eyes[e], A.sizes.eye, plainEye > 0.5);
        ctx.stroke();
        // Only fill the iris once its nodes have settled (not mid fly-in / scatter).
        let spread = 0;
        for (let k = 0; k < A.sizes.iris; k++) {
          const i = A.irises[e] + k;
          spread += Math.abs(x[i] - hx[i]) + Math.abs(y[i] - hy[i]);
        }
        const irisSettled = clamp01(1 - (spread / A.sizes.iris - 4) / 20);
        const irisVis = Math.min(1, f.open[e]) * plainEye * irisSettled;
        if (irisVis < 0.15) continue;
        ctx.fillStyle = ink;
        ctx.globalAlpha = 0.92 * irisVis;
        strokeRun(A.irises[e], A.sizes.iris, true);
        ctx.fill();
        if (irisVis > 0.6 && !f.dizzy) {
          const [ix, iy] = centre(A.irises[e], A.sizes.iris, x, y);
          const r = R * IRIS_R * f.pupil * 0.32;
          ctx.fillStyle = bg;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(ix - r * 0.8, iy - r * 0.9, r, 0, Math.PI * 2);
          ctx.arc(ix + r * 0.9, iy + r * 0.6, r * 0.45, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 0.95;
      }

      // Nose + mouth. The nose only fills once settled (a stretched triangle mid fly-in looks broken).
      let noseSpread = 0;
      for (let k = 0; k < 3; k++) noseSpread += Math.abs(x[A.nose + k] - hx[A.nose + k]) + Math.abs(y[A.nose + k] - hy[A.nose + k]);
      ctx.fillStyle = ink;
      ctx.globalAlpha = 0.95 * clamp01(1 - (noseSpread / 3 - 3) / 12);
      strokeRun(A.nose, 3, true);
      ctx.fill();
      const mouthIn = settled(A.mouth, A.sizes.mouth);
      ctx.globalAlpha = 0.95 * mouthIn;
      ctx.lineWidth = 1.4;
      strokeRun(A.mouth, A.sizes.mouth, f.mouthOpen > 0.4 || f.chew > 0.4);
      ctx.stroke();
      const [mx, my] = centre(A.mouth, A.sizes.mouth, x, y);

      // Fangs (hiss / attack).
      if (pose.fangs > 0.05) {
        ctx.fillStyle = ink;
        ctx.globalAlpha = pose.fangs * mouthIn;
        const fl = R * 0.07 * pose.fangs;
        for (const side of [-1, 1]) {
          const fx = mx + side * R * 0.055;
          const fy = my - R * 0.035;
          ctx.beginPath();
          ctx.moveTo(fx - R * 0.018, fy);
          ctx.lineTo(fx + R * 0.018, fy);
          ctx.lineTo(fx, fy + fl);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Blep: a little tongue.
      if (pose.tongue > 0.05) {
        ctx.fillStyle = signal;
        ctx.globalAlpha = 0.9 * mouthIn;
        ctx.beginPath();
        ctx.ellipse(mx, my + R * 0.03 + R * 0.04 * pose.tongue, R * 0.035, R * 0.05 * pose.tongue, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Angry brows: slanted down toward the nose.
      if (pose.angry > 0.05) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = pose.angry;
        for (let e = 0; e < 2; e++) {
          const side = e === 0 ? -1 : 1;
          const [ex, ey] = centre(A.eyes[e], A.sizes.eye, x, y);
          const top = ey - R * EYE_H * 1.15;
          ctx.beginPath();
          ctx.moveTo(ex + side * R * 0.2, top - R * 0.06 * pose.angry);
          ctx.lineTo(ex - side * R * 0.17, top + R * 0.07 * pose.angry);
          ctx.stroke();
        }
      }

      // Tear from a poked eye.
      if (pose.tear) {
        const [ex, ey] = centre(A.eyes[pose.tear.side], A.sizes.eye, x, y);
        const p = pose.tear.age / 1300;
        const ty = ey + R * EYE_H * 0.9 + p * R * 0.5;
        const tx = ex + (pose.tear.side === 0 ? 1 : -1) * R * 0.05;
        ctx.fillStyle = signal;
        ctx.globalAlpha = 1 - p;
        ctx.beginPath();
        ctx.moveTo(tx, ty - 6);
        ctx.quadraticCurveTo(tx + 4, ty, tx, ty + 3);
        ctx.quadraticCurveTo(tx - 4, ty, tx, ty - 6);
        ctx.fill();
      }

      // Hearts rising when she's blissed out from petting.
      if (pose.hearts) {
        ctx.strokeStyle = signal;
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          const p = (t * 0.5 + k / 3) % 1;
          const hxp = cx + R * (-0.5 + k * 0.5) + Math.sin(t * 2 + k) * 6;
          const hyp = cy - R * (1.05 + p * 0.7);
          const sz = 5 + k;
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
          ctx.beginPath();
          ctx.moveTo(hxp, hyp + sz * 0.9);
          ctx.bezierCurveTo(hxp - sz * 1.4, hyp - sz * 0.2, hxp - sz * 0.6, hyp - sz * 1.1, hxp, hyp - sz * 0.3);
          ctx.bezierCurveTo(hxp + sz * 0.6, hyp - sz * 1.1, hxp + sz * 1.4, hyp - sz * 0.2, hxp, hyp + sz * 0.9);
          ctx.stroke();
        }
      }

      // Bite / claw marks where she attacked the cursor.
      for (const m of pose.marks) {
        const life = 1 - m.age / 1100;
        if (life <= 0) continue;
        ctx.strokeStyle = hurtInk;
        ctx.fillStyle = hurtInk;
        ctx.globalAlpha = Math.min(1, life * 1.6);
        if (m.kind === "claw") {
          const grow = Math.min(1, m.age / 110);
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let k = -1; k <= 1; k++) {
            const ox = k * 9;
            ctx.moveTo(m.x - 16 + ox, m.y - 18);
            ctx.lineTo(m.x - 16 + ox + 30 * grow, m.y - 18 + 34 * grow);
          }
          ctx.stroke();
        } else {
          // Two rows of little teeth around the bite point.
          for (const row of [-1, 1]) {
            for (let k = -2; k <= 2; k++) {
              const tx = m.x + k * 6;
              const ty = m.y + row * (9 - Math.abs(k));
              ctx.beginPath();
              ctx.moveTo(tx - 2.5, ty);
              ctx.lineTo(tx + 2.5, ty);
              ctx.lineTo(tx, ty - row * 5);
              ctx.closePath();
              ctx.fill();
            }
          }
        }
      }

      // Sleepy z's.
      if (pose.zzz) {
        ctx.fillStyle = ink;
        ctx.font = `12px ${mono}`;
        for (let k = 0; k < 3; k++) {
          const p = (t * 0.45 + k / 3) % 1;
          ctx.globalAlpha = Math.sin(p * Math.PI) * 0.8;
          ctx.fillText("z", cx + R * (0.7 + p * 0.5), cy - R * (0.9 + p * 0.6));
        }
      }

      // Pointer node + tethers (not while being petted or eating).
      if (pointer.active && !pose.petting && !pose.eating) {
        ctx.strokeStyle = signal;
        ctx.lineWidth = 0.6;
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        for (let k = 0; k < tetherCount; k++) {
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(x[tether[k]], y[tether[k]]);
        }
        ctx.stroke();
        const holding = pointer.down && now - pointer.downAt > HOLD_MS;
        if (holding) {
          ctx.globalAlpha = 0.4;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(pointer.x, pointer.y, WELL_RADIUS, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      for (const w of waves) {
        const age = now - w.born;
        if (age > WAVE_MS) continue;
        ctx.strokeStyle = signal;
        ctx.globalAlpha = 0.5 * (1 - age / WAVE_MS);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(w.x, w.y, Math.max(0, age * WAVE_SPEED), 0, Math.PI * 2); // click time can trail the frame clock
        ctx.stroke();
      }

      if (pose.fakeCursor) arrow(pose.fakeCursor.x, pose.fakeCursor.y, pose.fakeCursor.scale, pose.fakeCursor.rot);

      ctx.globalAlpha = 0.55;
      ctx.fillStyle = ink;
      ctx.font = `10px ${mono}`;
      ctx.fillText(`// mood: ${pose.mood}`, cx - R * 0.45, cy + R * 1.4);
      ctx.globalAlpha = 1;
    };

    // ── Loop ──
    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const t = now * 0.001;
      const [mouthX, mouthY] = centre(A.mouth, A.sizes.mouth);
      const pose = brain.update(now, {
        active: pointer.active,
        x: pointer.x,
        y: pointer.y,
        speed: pointer.speed,
        vx: pointer.vx,
        cx,
        cy,
        R,
        mouthX,
        mouthY,
        width,
        height,
      });
      setCursorHidden(pose.hideCursor);

      const nx = pointer.active ? Math.max(-1, Math.min(1, (pointer.x - cx) / (width * 0.45))) : Math.sin(t * 0.4) * 0.35;
      const ny = pointer.active ? Math.max(-1, Math.min(1, (pointer.y - cy) / (height * 0.5))) : Math.cos(t * 0.33) * 0.2;
      const spin = pose.spin ? Math.sin(t * 6) * 0.35 : 0;
      yaw += (nx * 0.6 + spin + pose.yawOffset - yaw) * 0.06;
      pitch += (ny * 0.35 - pitch) * 0.06;

      shapeFace(A, pose.face, t);
      project(pose, t);
      if (!placed) {
        for (let i = 0; i < total; i++) {
          const a = (i * 2.399) % (Math.PI * 2);
          const r = 120 + ((i * 7919) % 500);
          x[i] = hx[i] + Math.cos(a) * r;
          y[i] = hy[i] + Math.sin(a) * r;
        }
        placed = true;
      }

      const holding = pointer.down && now - pointer.downAt > HOLD_MS;
      const inHead = Math.hypot(pointer.x - cx, pointer.y - cy) < R;
      const speedK = Math.max(0, Math.min(1, (pointer.speed - 3) / 10));
      const repelK = pose.eating ? 0 : inHead ? speedK : Math.max(0.35, speedK);
      const force = 1 + pointer.speed * 0.06;
      pointer.speed *= 0.9;
      pointer.vx *= 0.9;
      for (let k = waves.length - 1; k >= 0; k--) if (now - waves[k].born > WAVE_MS) waves.splice(k, 1);

      let tetherCount = 0;
      const r2 = REPEL_RADIUS * REPEL_RADIUS;
      const ringIn = (REPEL_RADIUS * 0.95) ** 2;
      const ringOut = (REPEL_RADIUS * 1.8) ** 2;
      for (let i = 0; i < total; i++) {
        const k = i < A.body ? SPRING : SPRING * 2.2;
        let ax = (hx[i] - x[i]) * k;
        let ay = (hy[i] - y[i]) * k;
        if (pointer.active) {
          const dx = x[i] - pointer.x;
          const dy = y[i] - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (holding) {
            if (d2 < WELL_RADIUS * WELL_RADIUS && d2 > 1) {
              const d = Math.sqrt(d2);
              const fw = (1 - d / WELL_RADIUS) * 2.4;
              ax -= (dx / d) * fw + (dy / d) * 0.6;
              touched[i] = 14;
              ay -= (dy / d) * fw - (dx / d) * 0.6;
            }
          } else if (d2 < r2 && d2 > 0.01 && repelK > 0) {
            const d = Math.sqrt(d2);
            // Face features resist the push so her expression stays readable.
            const fr = (1 - d / REPEL_RADIUS) ** 2 * 6 * force * repelK * (i < A.body ? 1 : 0.25);
            ax += (dx / d) * fr;
            touched[i] = 14;
            ay += (dy / d) * fr;
          } else if (i < A.body && hz[i] > 0 && d2 > ringIn && d2 < ringOut && tetherCount < tether.length) {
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
            const fw = (1 - band / 36) * 3.2 * (1 - (now - w.born) / WAVE_MS);
            ax += (dx / d) * fw;
            touched[i] = 14;
            ay += (dy / d) * fw;
          }
        }
        vx[i] = (vx[i] + ax) * DAMPING;
        vy[i] = (vy[i] + ay) * DAMPING;
        x[i] += vx[i];
        y[i] += vy[i];
        // Glow only where something pushed her — not from lag while her head turns.
        if (touched[i]) touched[i]--;
        hot[i] = i < A.body && touched[i] > 0 && (x[i] - hx[i]) ** 2 + (y[i] - hy[i]) ** 2 > 16 ? 1 : 0;
      }
      draw(pose, now, tetherCount);
      raf = requestAnimationFrame(frame);
    };

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      if (reduced) drawStill();
    });
    ro.observe(canvas);

    /** Reduced motion: one calm, static portrait. */
    function drawStill() {
      const now = 0;
      const pose = brain.update(now, {
        active: false, x: 0, y: 0, speed: 0, vx: 0, cx, cy, R, mouthX: 0, mouthY: 0, width, height,
      });
      shapeFace(A, pose.face, 0);
      project(pose, 0);
      x.set(hx);
      y.set(hy);
      draw(pose, now, 0);
    }

    if (reduced) {
      drawStill();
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
      document.documentElement.classList.remove("cat-ate-cursor");
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={className} />;
}

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
