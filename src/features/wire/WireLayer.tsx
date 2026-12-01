"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

const GROW_MS = 420;
const FADE_MS = 1800;
const MAX_BURSTS = 12;
const MAX_LABELS = 10;

type Line = { px: number; py: number; dx: number; dy: number; accent: boolean };
type Burst = { el: HTMLElement; lines: Line[]; born: number; released: number | null };

/** Rough drafting lines through a glyph box (page coords): stems, cap/base lines, diagonals. */
function linesForBox(x: number, y: number, w: number, h: number): Line[] {
  const make = (px: number, py: number, angle: number, accent = false): Line => {
    const a = angle + (Math.random() - 0.5) * 0.09;
    return { px, py, dx: Math.cos(a), dy: Math.sin(a), accent };
  };
  const diag = Math.atan2(h, w);
  return [
    make(x + w * 0.1, y + h / 2, Math.PI / 2),
    make(x + w * 0.9, y + h / 2, Math.PI / 2),
    make(x + w / 2, y + h * 0.1, 0),
    make(x + w / 2, y + h * 0.9, 0),
    make(x + w / 2, y + h / 2, -diag, true),
    make(x + w / 2, y + h / 2, diag),
  ];
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Page-wide construction lines. Hover (or tap) any `[data-wire-char]` and
 * drafting lines burst out of that glyph across the screen; crossings get
 * marked and labelled; the glyph turns to outline (`data-wired`). Lines are
 * anchored to the page so they scroll with the text, and fade slowly.
 */
export function WireLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || getPrefersReducedMotion()) return;

    const rootStyle = getComputedStyle(document.documentElement);
    const ink = rootStyle.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const signal = rootStyle.getPropertyValue("--signal").trim() || "#5ec8c5";
    const mono = rootStyle.getPropertyValue("--font-system").trim() || "monospace";

    const bursts: Burst[] = [];
    let over: HTMLElement | null = null;
    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const release = (el: HTMLElement | null, at: number) => {
      for (const b of bursts) if (b.el === el && b.released === null) b.released = at;
    };

    const spawn = (el: HTMLElement, now: number, holdMs = 0) => {
      const r = el.getBoundingClientRect();
      bursts.push({
        el,
        lines: linesForBox(r.left + scrollX, r.top + scrollY, r.width, r.height),
        born: now,
        released: holdMs ? now + holdMs : null,
      });
      el.dataset.wired = "1";
      while (bursts.length > MAX_BURSTS) {
        const old = bursts.shift();
        if (old && !bursts.some((b) => b.el === old.el)) delete old.el.dataset.wired;
      }
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-wire-char]") ?? null;
      if (el === over) return;
      const now = performance.now();
      release(over, now);
      if (el) spawn(el, now);
      over = el;
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("[data-wire-char]");
      if (el) spawn(el, performance.now(), 600);
    };
    const onLeave = () => {
      release(over, performance.now());
      over = null;
    };

    const alphaOf = (b: Burst, now: number) =>
      b.released === null || now < b.released ? 1 : Math.max(0, 1 - (now - b.released) / FADE_MS);

    const frame = (now: number) => {
      raf = 0;
      ctx.clearRect(0, 0, width, height);
      const ox = scrollX;
      const oy = scrollY;
      const L = Math.hypot(width, height) * 1.2;
      const live: { l: Line; a: number; reach: number; px: number; py: number }[] = [];

      for (let k = bursts.length - 1; k >= 0; k--) {
        const b = bursts[k];
        const a = alphaOf(b, now);
        if (a <= 0) {
          if (!bursts.some((o) => o !== b && o.el === b.el)) delete b.el.dataset.wired;
          bursts.splice(k, 1);
          continue;
        }
        const reach = easeOut(Math.min(1, (now - b.born) / GROW_MS)) * L;
        for (const l of b.lines) live.push({ l, a, reach, px: l.px - ox, py: l.py - oy });
      }

      ctx.lineWidth = 0.75;
      for (const { l, a, reach, px, py } of live) {
        ctx.globalAlpha = (l.accent ? 0.7 : 0.38) * a;
        ctx.strokeStyle = l.accent ? signal : ink;
        ctx.beginPath();
        ctx.moveTo(px - l.dx * reach, py - l.dy * reach);
        ctx.lineTo(px + l.dx * reach, py + l.dy * reach);
        ctx.stroke();
      }

      // Crossings, marked like a drafting table.
      ctx.font = `9px ${mono}`;
      ctx.strokeStyle = signal;
      ctx.fillStyle = ink;
      const labels: number[] = [];
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const A = live[i];
          const B = live[j];
          const den = A.l.dx * B.l.dy - A.l.dy * B.l.dx;
          if (Math.abs(den) < 0.05) continue;
          const t = ((B.px - A.px) * B.l.dy - (B.py - A.py) * B.l.dx) / den;
          const s = ((B.px - A.px) * A.l.dy - (B.py - A.py) * A.l.dx) / den;
          if (Math.abs(t) > A.reach || Math.abs(s) > B.reach) continue;
          const ix = A.px + A.l.dx * t;
          const iy = A.py + A.l.dy * t;
          if (ix < 0 || iy < 0 || ix > width || iy > height) continue;
          const a = Math.min(A.a, B.a);
          ctx.globalAlpha = 0.8 * a;
          ctx.beginPath();
          ctx.arc(ix, iy, 2.6, 0, Math.PI * 2);
          ctx.stroke();
          const crowded = labels.some(
            (v, k) => k % 2 === 0 && Math.abs(v - ix) < 30 && Math.abs(labels[k + 1] - iy) < 30,
          );
          if (labels.length < MAX_LABELS * 2 && Math.abs(t) > 40 && Math.abs(s) > 40 && !crowded) {
            ctx.globalAlpha = 0.55 * a;
            ctx.fillText(`${(ix + ox) | 0},${(iy + oy) | 0}`, ix + 5, iy - 5);
            labels.push(ix, iy);
          }
        }
      }
      ctx.globalAlpha = 1;
      if (bursts.length) raf = requestAnimationFrame(frame);
    };

    const onScroll = () => {
      if (bursts.length && !raf) raf = requestAnimationFrame(frame);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerover", onMove, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerover", onMove);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
      for (const b of bursts) delete b.el.dataset.wired;
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="wire-layer" />;
}
