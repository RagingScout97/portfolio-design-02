"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

/** Blocks that build on the way in (below the hero) … */
const ASSEMBLE = "main section:not(#root) > *";
/** … and every block, hero included, breaks down on the way out at the top.
 *  (The cat's canvas is excluded: she assembles herself.) */
const ALL = "main section > *:not(.hero-face)";

const ENTER_BAND = 0.3; // while scrolling: blocks build across the bottom 30% of the viewport…
const EXIT_BAND = 0.18; // …and break down across the top 18%
const IDLE_MS = 160; // scrolling has "stopped" after this long without a scroll event
const SPEED = 1.25; // progress per second (~0.8s from nothing to built)
const MAX_LINES = 36;

/** A block's build graph, in coordinates relative to the block's top-left. */
type Graph = {
  nx: Float32Array; // node positions
  ny: Float32Array;
  delay: Float32Array; // 0..1: when the node appears (reading order)
  edges: Uint16Array; // pairs
  edgeDelay: Float32Array;
  corners: number; // nodes [0, 4) are the block's box corners
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Build a graph from where the block's content actually is: its box corners,
 * then for each text line (Range rects) a chain of nodes along the line, a spine
 * linking line starts down the left, and cross-links between line ends.
 */
function buildGraph(el: HTMLElement): Graph {
  const base = el.getBoundingClientRect();
  const lines: DOMRect[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) if (r.width > 4 && r.height > 4) lines.push(r);
  }
  el.querySelectorAll("canvas, img, svg, textarea, button").forEach((m) => lines.push(m.getBoundingClientRect()));
  lines.sort((a, b) => a.top - b.top || a.left - b.left);
  const picked = lines.slice(0, MAX_LINES);

  const xs: number[] = [];
  const ys: number[] = [];
  const edges: number[] = [];
  const add = (x: number, y: number) => {
    xs.push(x);
    ys.push(y);
    return xs.length - 1;
  };
  const W = base.width;
  const H = base.height;
  const tl = add(0, 0);
  const tr = add(W, 0);
  const br = add(W, H);
  const bl = add(0, H);
  edges.push(tl, tr, tr, br, br, bl, bl, tl);

  let prevStart = -1;
  let prevEnd = -1;
  for (const r of picked) {
    const y = r.top - base.top + r.height / 2;
    const x0 = r.left - base.left;
    const x1 = r.right - base.left;
    const steps = Math.max(1, Math.min(6, Math.round((x1 - x0) / 140)));
    const start = add(x0, y);
    let prev = start;
    for (let k = 1; k <= steps; k++) {
      const n = add(x0 + ((x1 - x0) * k) / steps, y);
      edges.push(prev, n);
      prev = n;
    }
    edges.push(prevStart >= 0 ? prevStart : tl, start); // spine down the line starts
    if (prevEnd >= 0 && Math.abs(xs[prevEnd] - xs[prev]) < 160) edges.push(prevEnd, prev); // cross-link line ends
    prevStart = start;
    prevEnd = prev;
  }
  if (prevStart >= 0) edges.push(prevStart, bl);

  const n = xs.length;
  const delay = new Float32Array(n);
  for (let i = 0; i < n; i++) delay[i] = clamp01((ys[i] / (H || 1)) * 0.75 + (xs[i] / (W || 1)) * 0.25);
  const edgeDelay = new Float32Array(edges.length / 2);
  for (let e = 0; e < edges.length; e += 2) edgeDelay[e / 2] = Math.max(delay[edges[e]], delay[edges[e + 1]]);

  return {
    nx: Float32Array.from(xs),
    ny: Float32Array.from(ys),
    delay,
    edges: Uint16Array.from(edges),
    edgeDelay,
    corners: 4,
  };
}

/**
 * Graph build. Each block is constructed as a graph — nodes pop in at its
 * corners and along its text lines, edges draw between them, then the content
 * fills in and the scaffold fades. Leaving blocks run it in reverse and drift up.
 * While scrolling, progress follows the scroll; when scrolling stops, everything
 * on screen completes. On load, the visible page builds once.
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
    const mono = css.getPropertyValue("--font-system").trim() || "monospace";

    const graphs = new WeakMap<Element, Graph>();
    const progress = new WeakMap<Element, number>();
    const leavingUp = new WeakMap<Element, boolean>();
    const written = new WeakMap<Element, number>();
    let width = 0;
    let height = 0;
    let raf = 0;
    let lastScroll = -1e9;
    let lastT = performance.now();
    let idleTimer = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      document.querySelectorAll(ALL).forEach((el) => graphs.delete(el)); // re-measure at new layout
      schedule();
    };

    const graphOf = (el: HTMLElement) => {
      let g = graphs.get(el);
      if (!g) {
        g = buildGraph(el); // opacity/transform don't change layout rects
        graphs.set(el, g);
      }
      return g;
    };

    /** Content fades in once the scaffold is up (c ≥ 0.55). */
    const setContent = (el: HTMLElement, c: number) => {
      const o = c >= 1 ? 1 : ease(clamp01((c - 0.55) / 0.45));
      if (written.get(el) === o) return;
      written.set(el, o);
      if (o >= 1) {
        el.style.removeProperty("opacity");
        el.style.removeProperty("translate");
      } else {
        el.style.opacity = o.toFixed(3);
        el.style.translate = `0 ${((1 - o) * (leavingUp.get(el) ? -8 : 10)).toFixed(1)}px`;
      }
    };

    const drawGraph = (el: HTMLElement, r: DOMRect, c: number) => {
      const g = graphOf(el);
      const up = leavingUp.get(el) === true;
      // Scaffold is fully visible mid-build and fades as the content takes over.
      const scaffold = c < 0.75 ? 1 : 1 - (c - 0.75) / 0.25;
      if (scaffold <= 0.01) return;
      const t = clamp01(c / 0.8); // build clock for nodes/edges
      const drift = up ? (1 - c) * -40 : 0;
      const sx = r.width / (g.nx[1] || 1);

      const px = (i: number) => r.left + g.nx[i] * sx;
      const py = (i: number) => r.top + g.ny[i] + drift;

      // Edges draw from one end toward the other.
      ctx.lineWidth = 0.8;
      for (let e = 0; e < g.edges.length; e += 2) {
        const a = g.edges[e];
        const b = g.edges[e + 1];
        const f = clamp01((t - g.edgeDelay[e / 2] * 0.6) / 0.35);
        if (f <= 0) continue;
        const box = a < g.corners && b < g.corners;
        ctx.strokeStyle = box ? ink : signal;
        ctx.globalAlpha = scaffold * (box ? 0.3 : 0.55);
        const ax = px(a);
        const ay = py(a);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (px(b) - ax) * f, ay + (py(b) - ay) * f);
        ctx.stroke();
      }

      // Nodes pop in (overshoot) in reading order.
      for (let i = 0; i < g.nx.length; i++) {
        const f = clamp01((t - g.delay[i] * 0.6) / 0.15);
        if (f <= 0) continue;
        const pop = f < 1 ? 1 + Math.sin(f * Math.PI) * 0.8 : 1;
        const s = (i < g.corners ? 4 : 2.6) * pop;
        ctx.globalAlpha = scaffold * (i < g.corners ? 0.9 : 0.8);
        ctx.fillStyle = i < g.corners ? signal : ink;
        ctx.fillRect(px(i) - s / 2, py(i) - s / 2, s, s);
      }

      // Drafting label on the top-left corner while the frame is going up.
      if (t > 0.1 && scaffold > 0.3) {
        ctx.globalAlpha = scaffold * 0.55;
        ctx.fillStyle = ink;
        ctx.font = `9px ${mono}`;
        ctx.fillText(`${Math.round(r.width)}×${Math.round(r.height)}`, px(0) + 6, py(0) - 5);
      }
    };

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
        if (r.bottom <= 0 || r.top >= height) {
          // Off screen: reset so it builds again when it comes back into view.
          progress.set(el, 0);
          setContent(el, 0);
          return;
        }

        // Target: while scrolling, follow the scroll (build in the bottom band,
        // break down in the top band — never at the very top of the page).
        // At rest, everything on screen completes.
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
          if (target < c) leavingUp.set(el, r.top < height * 0.5);
          else leavingUp.set(el, false);
          const step = dt * (target < c ? SPEED * 1.4 : SPEED);
          c = target > c ? Math.min(target, c + step) : Math.max(target, c - step);
          busy = true;
        }
        progress.set(el, c);
        setContent(el, c);
        if (c > 0 && c < 1) drawGraph(el, r, c);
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
      // Wake once scrolling stops so everything on screen completes.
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
      document.querySelectorAll<HTMLElement>(ALL).forEach((el) => {
        el.style.removeProperty("opacity");
        el.style.removeProperty("translate");
      });
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="assemble-layer" />;
}
