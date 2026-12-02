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
const SPEED = 1.1; // progress per second (~0.9s from nothing to built)

const LINE_STEP = 26; // px between dots along a line of text
const FILL_STEP = 64; // px grid for sparse structural dots inside the block
const LINK_R = 58; // px: dots link to near neighbours only (a mesh, not long rules)
const LINKS = 3; // nearest neighbours per dot
const MAX_NODES = 170;

/** Sweep directions, cycled block to block: → ← ↓ ↑ */
type Dir = 0 | 1 | 2 | 3;

/** A block's build graph, in coordinates relative to the block's top-left. */
type Graph = {
  nx: Float32Array;
  ny: Float32Array;
  delay: Float32Array; // 0..1 along the sweep direction
  tint: Uint8Array; // 1 = accent dot
  size: Float32Array;
  edges: Uint16Array;
  edgeDelay: Float32Array;
  dir: Dir;
  w: number;
  h: number;
};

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
 * A network graph shaped like the block's content: dots along every text line
 * (Range rects) and media box, a sparse jittered fill for structure, corners —
 * each dot linked to its few nearest neighbours.
 */
function buildGraph(el: HTMLElement, dir: Dir, seed: number): Graph {
  const base = el.getBoundingClientRect();
  const W = base.width;
  const H = base.height;
  const rand = rng(seed);
  const boxes: DOMRect[] = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) if (r.width > 4 && r.height > 4) boxes.push(r);
  }
  el.querySelectorAll("canvas, img, svg, textarea, button").forEach((m) => boxes.push(m.getBoundingClientRect()));

  const xs: number[] = [];
  const ys: number[] = [];
  const accent: number[] = [];
  const add = (x: number, y: number, a = 0) => {
    xs.push(x);
    ys.push(y);
    accent.push(a);
  };

  // Corners anchor the frame.
  add(0, 0, 1);
  add(W, 0, 1);
  add(W, H, 1);
  add(0, H, 1);

  // Dots along text lines / around media.
  for (const r of boxes) {
    const x0 = r.left - base.left;
    const x1 = r.right - base.left;
    const y0 = r.top - base.top;
    const media = r.height > 60;
    const rows = media ? [y0, y0 + r.height] : [y0 + r.height / 2];
    for (const y of rows) {
      for (let x = x0; x <= x1 + 0.5; x += LINE_STEP) add(x + (rand() - 0.5) * 6, y + (rand() - 0.5) * 6);
    }
    if (media) for (let y = y0 + LINE_STEP; y < y0 + r.height; y += LINE_STEP * 1.5) {
      add(x0, y);
      add(x1, y);
    }
  }

  // Sparse structural fill so empty areas still read as part of the network.
  for (let y = FILL_STEP / 2; y < H; y += FILL_STEP) {
    for (let x = FILL_STEP / 2; x < W; x += FILL_STEP) {
      if (rand() < 0.45) add(x + (rand() - 0.5) * FILL_STEP * 0.6, y + (rand() - 0.5) * FILL_STEP * 0.6);
    }
  }

  // Thin to a budget (keep the 4 corners).
  let idx = xs.map((_, i) => i);
  if (idx.length > MAX_NODES) {
    const keep = idx.slice(0, 4);
    const rest = idx.slice(4);
    const stride = rest.length / (MAX_NODES - 4);
    for (let k = 0; k < MAX_NODES - 4; k++) keep.push(rest[Math.floor(k * stride)]);
    idx = keep;
  }
  const n = idx.length;
  const nx = new Float32Array(n);
  const ny = new Float32Array(n);
  const tint = new Uint8Array(n);
  const size = new Float32Array(n);
  idx.forEach((src, i) => {
    nx[i] = xs[src];
    ny[i] = ys[src];
    tint[i] = accent[src] || rand() < 0.14 ? 1 : 0;
    size[i] = accent[src] ? 3.4 : 1.8 + rand() * 1.4;
  });

  // Each dot links to its nearest few neighbours within LINK_R.
  const edges: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < n; i++) {
    const near: [number, number][] = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const d = (nx[j] - nx[i]) ** 2 + (ny[j] - ny[i]) ** 2;
      if (d < LINK_R * LINK_R) near.push([d, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < Math.min(LINKS, near.length); k++) {
      const j = near[k][1];
      const key = i < j ? i * 4096 + j : j * 4096 + i;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push(i, j);
    }
  }

  // When each dot appears: its position along the sweep, plus a little scatter.
  const delay = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const along = dir === 0 ? nx[i] / (W || 1) : dir === 1 ? 1 - nx[i] / (W || 1) : dir === 2 ? ny[i] / (H || 1) : 1 - ny[i] / (H || 1);
    delay[i] = clamp01(along * 0.9 + rand() * 0.1);
  }
  const edgeDelay = new Float32Array(edges.length / 2);
  for (let e = 0; e < edges.length; e += 2) edgeDelay[e / 2] = Math.max(delay[edges[e]], delay[edges[e + 1]]);

  return { nx, ny, delay, tint, size, edges: Uint16Array.from(edges), edgeDelay, dir, w: W, h: H };
}

/**
 * Graph build. Each block is constructed as a network graph that sweeps across
 * it (→ ← ↓ ↑, cycling block to block): a scan line leads, dots pop in as it
 * passes, links connect behind it, and the content is revealed in the same
 * direction just behind the graph; then the scaffold fades. Leaving blocks run
 * it in reverse and drift up. While scrolling, progress follows the scroll;
 * when scrolling stops everything on screen completes; on load the visible
 * page builds once.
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

    const graphs = new WeakMap<Element, Graph>();
    const dirs = new WeakMap<Element, Dir>();
    const progress = new WeakMap<Element, number>();
    const leavingUp = new WeakMap<Element, boolean>();
    const written = new WeakMap<Element, string>();
    let nextDir = 0;
    let seed = 97;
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

    const dirOf = (el: Element): Dir => {
      let d = dirs.get(el);
      if (d === undefined) {
        d = (nextDir++ % 4) as Dir;
        dirs.set(el, d);
      }
      return d;
    };

    const graphOf = (el: HTMLElement) => {
      let g = graphs.get(el);
      if (!g) {
        g = buildGraph(el, dirOf(el), seed++); // clip/opacity don't change layout rects
        graphs.set(el, g);
      }
      return g;
    };

    /** Content is revealed in the sweep direction, trailing the graph front. */
    const setContent = (el: HTMLElement, c: number) => {
      const o = c >= 1 ? 1 : ease(clamp01((c - 0.3) / 0.6));
      // End states get their own keys so a value that rounds to "1.000" can't skip the final cleanup.
      const key = o >= 1 ? "done" : o <= 0 ? "hidden" : o.toFixed(3);
      if (written.get(el) === key) return;
      written.set(el, key);
      if (o >= 1) {
        el.style.removeProperty("clip-path");
        el.style.removeProperty("opacity");
        return;
      }
      if (o <= 0) {
        el.style.opacity = "0";
        return;
      }
      el.style.removeProperty("opacity");
      const hidden = `calc(${((1 - o) * 100).toFixed(1)}% - 8px)`;
      const m = "-8px";
      const d = dirOf(el);
      el.style.clipPath =
        d === 0
          ? `inset(${m} ${hidden} ${m} ${m})`
          : d === 1
            ? `inset(${m} ${m} ${m} ${hidden})`
            : d === 2
              ? `inset(${m} ${m} ${hidden} ${m})`
              : `inset(${hidden} ${m} ${m} ${m})`;
    };

    const drawGraph = (el: HTMLElement, r: DOMRect, c: number) => {
      const g = graphOf(el);
      const scaffold = c < 0.8 ? 1 : 1 - (c - 0.8) / 0.2;
      if (scaffold <= 0.01) return;
      const t = clamp01(c / 0.75); // build clock
      const drift = leavingUp.get(el) ? (1 - c) * -36 : 0;
      const sx = r.width / (g.w || 1);
      const sy = r.height / (g.h || 1);
      const X = (i: number) => r.left + g.nx[i] * sx;
      const Y = (i: number) => r.top + g.ny[i] * sy + drift;

      // Scan line leading the sweep.
      const front = clamp01(t / 0.9);
      if (front > 0 && front < 1) {
        ctx.strokeStyle = signal;
        ctx.globalAlpha = 0.45 * scaffold;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (g.dir < 2) {
          const fx = r.left + (g.dir === 0 ? front : 1 - front) * r.width;
          ctx.moveTo(fx, r.top + drift - 6);
          ctx.lineTo(fx, r.bottom + drift + 6);
        } else {
          const fy = r.top + (g.dir === 2 ? front : 1 - front) * r.height + drift;
          ctx.moveTo(r.left - 6, fy);
          ctx.lineTo(r.right + 6, fy);
        }
        ctx.stroke();
      }

      // Links grow from the earlier dot toward the later one.
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = signal;
      ctx.globalAlpha = 0.42 * scaffold;
      ctx.beginPath();
      for (let e = 0; e < g.edges.length; e += 2) {
        const f = clamp01((t - g.edgeDelay[e / 2] * 0.8) / 0.14);
        if (f <= 0) continue;
        let a = g.edges[e];
        let b = g.edges[e + 1];
        if (g.delay[a] > g.delay[b]) [a, b] = [b, a];
        const ax = X(a);
        const ay = Y(a);
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + (X(b) - ax) * f, ay + (Y(b) - ay) * f);
      }
      ctx.stroke();

      // Dots pop in as the front passes.
      for (const tint of [0, 1]) {
        ctx.fillStyle = tint ? signal : ink;
        ctx.globalAlpha = scaffold * (tint ? 0.95 : 0.8);
        ctx.beginPath();
        for (let i = 0; i < g.nx.length; i++) {
          if (g.tint[i] !== tint) continue;
          const f = clamp01((t - g.delay[i] * 0.8) / 0.1);
          if (f <= 0) continue;
          const pop = f < 1 ? 1 + Math.sin(f * Math.PI) * 0.9 : 1;
          const rr = (g.size[i] / 2) * pop;
          ctx.moveTo(X(i) + rr, Y(i));
          ctx.arc(X(i), Y(i), rr, 0, Math.PI * 2);
        }
        ctx.fill();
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
          leavingUp.set(el, target < c && r.top < height * 0.5);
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
        el.style.removeProperty("clip-path");
        el.style.removeProperty("opacity");
      });
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="assemble-layer" />;
}
