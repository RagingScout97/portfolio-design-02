"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

/** Blocks that get built by cursors on the way down and torn down on the way up. */
const TARGETS = "main section:not(#root) > *";
const HIDDEN = "polygon(0 0, 0 0, 0 0)";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Scroll-scrubbed construction crew. Each block goes through three stages as
 * it scrolls in — (1) a cursor draws its box, (2) skeleton bars appear where
 * lines will be, (3) the content is "typed" in row by row, left→right,
 * top→bottom. Progress comes from scroll position, so scrolling up runs it
 * backwards (teardown).
 */
export function BuildLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || getPrefersReducedMotion()) return;

    const rootStyle = getComputedStyle(document.documentElement);
    const ink = rootStyle.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const dim = rootStyle.getPropertyValue("--foreground-dim").trim() || "#4a4a46";
    const signal = rootStyle.getPropertyValue("--signal").trim() || "#5ec8c5";
    const mono = rootStyle.getPropertyValue("--font-system").trim() || "monospace";

    const last = new WeakMap<Element, number>();
    const dir = new WeakMap<Element, number>();
    const rowH = new WeakMap<Element, number>();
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
      schedule();
    };

    const lineHeightOf = (el: Element) => {
      let h = rowH.get(el);
      if (h === undefined) {
        const lh = parseFloat(getComputedStyle(el).lineHeight);
        h = Math.min(44, Math.max(22, Number.isFinite(lh) ? lh : 26));
        rowH.set(el, h);
      }
      return h;
    };

    const cursor = (x: number, y: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 17);
      ctx.lineTo(x + 4.5, y + 12.5);
      ctx.lineTo(x + 8, y + 19);
      ctx.lineTo(x + 10.5, y + 18);
      ctx.lineTo(x + 7, y + 11.5);
      ctx.lineTo(x + 12.5, y + 11.5);
      ctx.closePath();
      ctx.globalAlpha = 1;
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.strokeStyle = signal;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    /** Point at distance d along the box perimeter (top → right → bottom → left). */
    const alongBox = (l: number, t: number, w: number, h: number, d: number) => {
      if (d <= w) return [l + d, t];
      if (d <= w + h) return [l + w, t + (d - w)];
      if (d <= 2 * w + h) return [l + w - (d - w - h), t + h];
      return [l, t + h - (d - 2 * w - h)];
    };

    const update = (now: number) => {
      raf = 0;
      ctx.clearRect(0, 0, width, height);
      let active = 0;
      // Scroll room left below: blocks near the page end must finish within it.
      const room = Math.max(0, document.documentElement.scrollHeight - height - window.scrollY);

      document.querySelectorAll<HTMLElement>(TARGETS).forEach((el, index) => {
        const r = el.getBoundingClientRect();
        if (r.height === 0) return;
        const span = Math.max(40, Math.min(height * 0.62, height - (r.top - room)));
        const p = r.height < 8 ? (r.top < height ? 1 : 0) : clamp01((height - r.top) / span);
        const prev = last.get(el);
        const rh = lineHeightOf(el);
        const rows = Math.max(1, Math.round(r.height / rh));
        const typing = clamp01((p - 0.42) / 0.58);
        const done = typing * rows;
        const row = Math.min(rows - 1, Math.floor(done));
        const frac = typing >= 1 ? 1 : done - row;

        if (prev === undefined || Math.abs(prev - p) > 0.0005) {
          if (prev !== undefined) dir.set(el, Math.sign(p - prev));
          last.set(el, p);
          if (p >= 1) el.style.clipPath = "none";
          else if (typing <= 0) el.style.clipPath = HIDDEN;
          else {
            const y0 = row * rh;
            const y1 = Math.min(r.height, (row + 1) * rh);
            const xw = frac * r.width;
            el.style.clipPath = `polygon(-4px -4px, calc(100% + 4px) -4px, calc(100% + 4px) ${y0}px, ${xw}px ${y0}px, ${xw}px ${y1}px, -4px ${y1}px)`;
          }
        }
        if (p <= 0 || p >= 1 || r.bottom < 0 || r.top > height) return;
        active++;

        const tearing = (dir.get(el) ?? 1) < 0;
        const tag = el.tagName.toLowerCase();
        const P = 2 * (r.width + r.height);

        // (1) The box, drawn along its perimeter.
        const boxP = clamp01(p / 0.3);
        ctx.strokeStyle = ink;
        ctx.lineWidth = 0.8;
        ctx.globalAlpha = 0.5 * (1 - typing * 0.7);
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(r.left, r.top);
        const steps = 48;
        for (let s = 1; s <= steps; s++) {
          const [bx, by] = alongBox(r.left, r.top, r.width, r.height, (s / steps) * boxP * P);
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // (2) Skeleton bars for rows not typed yet.
        const skel = clamp01((p - 0.22) / 0.2);
        if (skel > 0) {
          ctx.fillStyle = dim;
          for (let k = row; k < rows; k++) {
            const len = (0.45 + (((index * 7 + k * 13) % 10) / 10) * 0.5) * r.width * skel;
            const start = k === row && typing > 0 ? frac * r.width : 0;
            if (start >= len) continue;
            ctx.globalAlpha = 0.35;
            ctx.fillRect(r.left + start, r.top + k * rh + rh * 0.38, len - start, Math.max(3, rh * 0.22));
          }
        }

        // Cursor: on the box tip while boxing, on the typing point while typing.
        let ex: number;
        let ey: number;
        let label: string;
        if (typing > 0) {
          ex = r.left + frac * r.width;
          ey = r.top + row * rh;
          ctx.fillStyle = signal;
          ctx.globalAlpha = Math.sin(now * 0.012) > 0 ? 0.9 : 0.2;
          ctx.fillRect(ex, ey + 2, 2, rh - 4);
          label = `${tearing ? "− untype" : "+ type"} <${tag}> ${String(row + 1).padStart(2, "0")}/${rows}`;
        } else {
          [ex, ey] = alongBox(r.left, r.top, r.width, r.height, boxP * P);
          label = `${tearing ? "− unbox" : "+ box"} <${tag}> ${Math.round(r.width)}×${Math.round(r.height)}`;
        }
        cursor(ex + 2, ey + 4);
        ctx.font = `10px ${mono}`;
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = tearing ? ink : signal;
        ctx.fillText(label, ex + 18, ey + 30);
      });

      ctx.globalAlpha = 1;
      if (active) raf = requestAnimationFrame(update); // caret blink while mid-build
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", schedule, { passive: true });
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    document.documentElement.dataset.build = "on";

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", schedule);
      mo.disconnect();
      delete document.documentElement.dataset.build;
      document.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => (el.style.clipPath = ""));
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="build-layer" />;
}
