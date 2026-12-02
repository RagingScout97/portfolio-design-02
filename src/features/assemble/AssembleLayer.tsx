"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

/** Blocks that assemble on the way in (below the hero) … */
const ASSEMBLE = "main section:not(#root) > *";
/** … and every block, hero included, decimates on the way out at the top.
 *  (The cat's canvas is excluded: she assembles herself.) */
const ALL = "main section > *:not(.hero-face)";

const ENTER_BAND = 0.3; // while scrolling: bottom 30% of the viewport gathers…
const EXIT_BAND = 0.18; // …and the top 18% breaks into dots and drifts away
const IDLE_MS = 160; // scrolling "stopped" after this long without a scroll event
const SPEED = 1.5; // progress per second (~0.65s from dust to built)
const CELL = 6; // halftone cell (px) used for the dot mask
const MAX_POINTS = 900;
const LINK = 26; // px: neighbouring particles on a line link up into a graph

type Shape = { px: Float32Array; py: Float32Array; ox: Float32Array; oy: Float32Array; ux: Float32Array; uy: Float32Array; tint: Uint8Array; row: Uint16Array; n: number; w: number; h: number };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Sample particle targets for a block from where its content actually is:
 * text line boxes (via Range rects) and media boxes (canvas, img). Each target
 * gets a seeded scatter offset for assembling and an upward one for decaying.
 */
function sampleShape(el: HTMLElement, seed: number): Shape {
  const base = el.getBoundingClientRect();
  const boxes: DOMRect[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) if (r.width > 2 && r.height > 2) boxes.push(r);
  }
  el.querySelectorAll("canvas, img, svg, textarea").forEach((m) => boxes.push(m.getBoundingClientRect()));

  const pts: [number, number, number][] = [];
  boxes.forEach((r, b) => {
    const media = r.height > 80;
    const stepX = media ? 16 : 5;
    const rows = media ? Math.max(2, Math.round(r.height / 18)) : Math.max(1, Math.round(r.height / 9));
    for (let j = 0; j < rows; j++) {
      const y = r.top - base.top + ((j + 0.5) / rows) * r.height;
      for (let x = r.left - base.left + 2; x < r.right - base.left - 1; x += stepX) pts.push([x, y, b * 64 + j]);
    }
  });

  const stride = Math.max(1, Math.ceil(pts.length / MAX_POINTS));
  const n = Math.ceil(pts.length / stride);
  const rand = rng(seed);
  const s: Shape = {
    px: new Float32Array(n), py: new Float32Array(n), ox: new Float32Array(n), oy: new Float32Array(n),
    ux: new Float32Array(n), uy: new Float32Array(n), tint: new Uint8Array(n), row: new Uint16Array(n),
    n, w: base.width, h: base.height,
  };
  for (let i = 0, k = 0; k < pts.length; k += stride, i++) {
    const [x, y, row] = pts[k];
    s.px[i] = x + (rand() - 0.5) * 2;
    s.py[i] = y + (rand() - 0.5) * 2;
    s.row[i] = row;
    const a = rand() * Math.PI * 2;
    const d = 30 + rand() * 170;
    s.ox[i] = Math.cos(a) * d; // gather: comes in from all around
    s.oy[i] = Math.sin(a) * d * 0.7 - 25; // gathers from on-screen (just above), not from below the fold
    s.ux[i] = (rand() - 0.5) * 140; // decay: drifts up and apart
    s.uy[i] = -(40 + rand() * 180);
    s.tint[i] = rand() < 0.12 ? 1 : 0;
  }
  return s;
}

/**
 * Graph assembly. Scroll-scrubbed and reversible: entering blocks are built by
 * particles that gather into their text lines and link into a graph, while the
 * block itself condenses from a halftone dot mask into solid. Leaving blocks
 * break back into dots that drift up into nothing. Everything inside the middle
 * of the viewport is always fully built (so jumping to a section lands clean).
 */
export function AssembleLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || getPrefersReducedMotion()) return;

    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const signal = css.getPropertyValue("--signal").trim() || "#5ec8c5";

    const shapes = new WeakMap<Element, Shape>();
    const state = new WeakMap<Element, number>(); // last visibility written
    let seed = 97;
    let width = 0;
    let height = 0;
    let raf = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      document.querySelectorAll(ALL).forEach((el) => shapes.delete(el)); // re-sample at new layout
      schedule();
    };

    const shapeOf = (el: HTMLElement) => {
      let s = shapes.get(el);
      if (!s) {
        s = sampleShape(el, seed++); // masks/opacity don't affect layout, so rects are exact
        shapes.set(el, s);
      }
      return s;
    };

    const clearMask = (el: HTMLElement) => {
      el.style.removeProperty("mask-image");
      el.style.removeProperty("-webkit-mask-image");
      el.style.removeProperty("mask-size");
      el.style.removeProperty("-webkit-mask-size");
      el.style.removeProperty("opacity");
    };

    /** Halftone mask: v=0 nothing, small v = sparse dots, v=1 solid. */
    const setVisibility = (el: HTMLElement, v: number) => {
      const last = state.get(el);
      // Skip tiny changes, but always land the exact end states (built / hidden).
      if (last === v || (last !== undefined && Math.abs(last - v) < 0.004 && v > 0 && v < 1)) return;
      state.set(el, v);
      if (v >= 1) return clearMask(el);
      if (v <= 0.02) {
        el.style.opacity = "0";
        return;
      }
      el.style.removeProperty("opacity");
      const r = (v * CELL * 0.72).toFixed(2);
      const img = `radial-gradient(circle, #000 ${r}px, transparent ${(+r + 0.7).toFixed(2)}px)`;
      el.style.setProperty("mask-image", img);
      el.style.setProperty("-webkit-mask-image", img);
      el.style.setProperty("mask-size", `${CELL}px ${CELL}px`);
      el.style.setProperty("-webkit-mask-size", `${CELL}px ${CELL}px`);
    };

    // Per-block progress (0 = dust, 1 = built), animated over time toward a target.
    const progress = new WeakMap<Element, number>();
    const decaying = new WeakMap<Element, boolean>();
    let lastScroll = -1e9;
    let lastT = performance.now();
    let idleTimer = 0;

    const update = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      ctx.clearRect(0, 0, width, height);
      const scrolling = now - lastScroll < IDLE_MS;
      const room = Math.max(0, document.documentElement.scrollHeight - height - window.scrollY);
      const assembling = new Set(document.querySelectorAll(ASSEMBLE));
      let busy = false;

      document.querySelectorAll<HTMLElement>(ALL).forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height === 0) return;
        const onScreen = r.bottom > 0 && r.top < height;
        if (!onScreen) {
          // Off screen: reset to dust so it assembles again when it comes back.
          progress.set(el, 0);
          setVisibility(el, 0);
          return;
        }

        // Target: while scrolling, follow the scroll (gather in the bottom band,
        // decay in the top band — never at the very top of the page). At rest,
        // everything on screen completes.
        let target = 1;
        if (scrolling) {
          let enter = 1;
          if (assembling.has(el)) {
            const band = Math.max(24, Math.min(height * ENTER_BAND, height - (r.top - room)));
            enter = clamp01((height - r.top) / band);
          }
          const exit = window.scrollY > 4 ? clamp01((height * EXIT_BAND - r.bottom) / (height * EXIT_BAND)) : 0;
          target = Math.min(enter, 1 - exit);
        }

        let c = progress.get(el) ?? 0;
        if (c !== target) {
          const step = dt * (target < c ? SPEED * 1.3 : SPEED);
          c = target > c ? Math.min(target, c + step) : Math.max(target, c - step);
          busy = true;
        }
        if (target < c || (target === c && c < 1 && decaying.get(el))) decaying.set(el, r.top < height * 0.5);
        if (target > c) decaying.set(el, false);
        progress.set(el, c);
        setVisibility(el, ease(c));
        if (c >= 1 || c <= 0) return;

        const s = shapeOf(el);
        const leaving = decaying.get(el) === true;
        const k = ease(1 - c); // 0 = in place, 1 = scattered
        const alpha = leaving
          ? c * Math.min(1, (1 - c) * 6)
          : Math.min(1, c * 5) * (1 - ease(clamp01((c - 0.7) / 0.3)));
        if (alpha <= 0.01) return;

        // Particle positions this frame.
        const n = s.n;
        const xs = new Float32Array(n);
        const ys = new Float32Array(n);
        const sx = r.width / (s.w || 1);
        for (let i = 0; i < n; i++) {
          xs[i] = r.left + s.px[i] * sx + (leaving ? s.ux[i] : s.ox[i]) * k;
          ys[i] = r.top + s.py[i] + (leaving ? s.uy[i] : s.oy[i]) * k;
        }

        // Graph links between neighbours on the same line — strongest mid-build.
        const linkA = alpha * (leaving ? 0.35 : 0.7) * Math.sin(Math.PI * clamp01(1 - k * 0.9));
        if (linkA > 0.02) {
          ctx.strokeStyle = signal;
          ctx.lineWidth = 0.6;
          ctx.globalAlpha = linkA;
          ctx.beginPath();
          for (let i = 1; i < n; i++) {
            if (s.row[i] !== s.row[i - 1]) continue;
            const dx = xs[i] - xs[i - 1];
            const dy = ys[i] - ys[i - 1];
            if (dx * dx + dy * dy > LINK * LINK * (1 + k * 6)) continue;
            ctx.moveTo(xs[i - 1], ys[i - 1]);
            ctx.lineTo(xs[i], ys[i]);
          }
          ctx.stroke();
        }

        for (const tint of [0, 1]) {
          ctx.fillStyle = tint ? signal : ink;
          ctx.globalAlpha = alpha * (tint ? 0.9 : 0.75);
          ctx.beginPath();
          for (let i = 0; i < n; i++) {
            if (s.tint[i] !== tint) continue;
            const sz = 1.5 + k * 1.2;
            ctx.rect(xs[i] - sz / 2, ys[i] - sz / 2, sz, sz);
          }
          ctx.fill();
        }
      });
      ctx.globalAlpha = 1;
      if (busy || scrolling) schedule();
    };

    function schedule() {
      if (!raf) raf = requestAnimationFrame(update);
    }

    const onScroll = () => {
      lastScroll = performance.now();
      schedule();
      // Make sure we wake up once scrolling stops, so everything on screen completes.
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(schedule, IDLE_MS + 20);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    const mo = new MutationObserver(() => schedule());
    mo.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      window.clearTimeout(idleTimer);
      mo.disconnect();
      document.querySelectorAll<HTMLElement>(ALL).forEach(clearMask);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="assemble-layer" />;
}
