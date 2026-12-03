"use client";

import { useEffect, useRef } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

type Group = { id: string; label: string; items: string[] };
type Build = { name: string; tech: string[] };

type Node = { label: string; group: number; used: string[]; x: number; y: number; phase: number };

const HIT = 20;

/**
 * Skills as a graph. Each skill is a node in its group's cell;
 * two skills are linked when a build used both. Hover (or tap) a node to light
 * up what it was paired with and list the builds that used it.
 */
export function SkillGraph({ groups, projects }: { groups: Group[]; projects: Build[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = getPrefersReducedMotion();
    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue("--foreground").trim() || "#e8e8e3";
    const muted = css.getPropertyValue("--foreground-muted").trim() || "#8a8a84";
    const dim = css.getPropertyValue("--foreground-dim").trim() || "#4a4a46";
    const signal = css.getPropertyValue("--signal").trim() || "#5ec8c5";
    const mono = css.getPropertyValue("--font-system").trim() || "monospace";

    // ── Graph data ──
    const nodes: Node[] = [];
    const byKey = new Map<string, number>();
    groups.forEach((g, gi) =>
      g.items.forEach((item) => {
        const key = item.trim().toLowerCase();
        if (!key || byKey.has(key)) return;
        byKey.set(key, nodes.length);
        nodes.push({ label: item.trim(), group: gi, used: [], x: 0, y: 0, phase: nodes.length * 1.7 });
      }),
    );
    const weight = new Map<string, number>();
    for (const p of projects) {
      const ids = [...new Set(p.tech.map((t) => byKey.get(t.trim().toLowerCase())).filter((i): i is number => i !== undefined))];
      ids.forEach((i) => nodes[i].used.push(p.name));
      for (let a = 0; a < ids.length; a++)
        for (let b = a + 1; b < ids.length; b++) {
          const k = ids[a] < ids[b] ? `${ids[a]}:${ids[b]}` : `${ids[b]}:${ids[a]}`;
          weight.set(k, (weight.get(k) ?? 0) + 1);
        }
    }
    const edges = [...weight].map(([k, w]) => {
      const [a, b] = k.split(":").map(Number);
      return { a, b, w };
    });
    const neighbours = nodes.map(() => new Set<number>());
    edges.forEach(({ a, b }) => {
      neighbours[a].add(b);
      neighbours[b].add(a);
    });

    let width = 0;
    let height = 0;
    let hover = -1;
    let pinned = -1;
    let raf = 0;
    let visible = true;
    /** Top-left of each group's cell (for its label). */
    const cells: { x: number; y: number }[] = [];

    /**
     * Structured layout: one cell per group (3 columns, 2 on narrow screens),
     * skills stacked in a gentle zig-zag inside it. Edges then cross between
     * cells, so the network reads clearly and labels never collide.
     */
    const layout = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const cols = width < 640 ? 2 : 3;
      const rows = Math.ceil(groups.length / cols);
      const padX = 16;
      const padTop = 30;
      const cellW = (width - padX * 2) / cols;
      const cellH = (height - padTop - 34) / rows;
      cells.length = 0;
      groups.forEach((_, gi) => {
        const col = gi % cols;
        const row = Math.floor(gi / cols);
        cells.push({ x: padX + col * cellW, y: padTop + row * cellH });
      });
      const perGroup = groups.map(() => 0);
      const counts = groups.map((_, gi) => nodes.filter((n) => n.group === gi).length);
      nodes.forEach((n) => {
        const k = perGroup[n.group]++;
        const c = cells[n.group];
        const step = Math.min(38, (cellH - 30) / Math.max(1, counts[n.group]));
        n.x = c.x + 14 + (k % 2) * Math.min(26, cellW * 0.12);
        n.y = c.y + 22 + k * step;
      });
    };

    const pos = (n: Node, t: number) =>
      reduced ? [n.x, n.y] : [n.x + Math.sin(t * 0.7 + n.phase) * 2.2, n.y + Math.cos(t * 0.6 + n.phase) * 2.2];

    const draw = (now: number) => {
      raf = 0;
      const t = now * 0.001;
      ctx.clearRect(0, 0, width, height);
      const focus = hover >= 0 ? hover : pinned;
      const lit = (i: number) => focus < 0 || i === focus || neighbours[focus].has(i);
      const P = nodes.map((n) => pos(n, t));

      // Group labels at their cluster centroids.
      ctx.font = `10px ${mono}`;
      ctx.textAlign = "center";
      ctx.textAlign = "left";
      groups.forEach((g, gi) => {
        const c = cells[gi];
        if (!c) return;
        ctx.globalAlpha = focus < 0 ? 0.8 : 0.4;
        ctx.fillStyle = dim;
        ctx.fillText(`// ${g.label.toLowerCase()}`, c.x + 6, c.y + 4);
      });

      // Links.
      for (const { a, b, w } of edges) {
        const on = focus >= 0 && (a === focus || b === focus);
        ctx.strokeStyle = on ? signal : muted;
        ctx.globalAlpha = on ? 0.9 : focus >= 0 ? 0.06 : 0.16 + Math.min(0.3, w * 0.08);
        ctx.lineWidth = on ? 1.4 : 0.7 + Math.min(1.2, w * 0.3);
        ctx.beginPath();
        ctx.moveTo(P[a][0], P[a][1]);
        ctx.lineTo(P[b][0], P[b][1]);
        ctx.stroke();
      }

      // Nodes + labels.
      ctx.textAlign = "left";
      nodes.forEach((n, i) => {
        const [x, y] = P[i];
        const r = 3 + Math.min(4, n.used.length * 1.1);
        ctx.globalAlpha = lit(i) ? 1 : 0.2;
        ctx.fillStyle = i === focus ? signal : n.used.length ? ink : dim;
        ctx.beginPath();
        ctx.arc(x, y, i === focus ? r + 2 : r, 0, Math.PI * 2);
        ctx.fill();
        if (i === focus) {
          ctx.strokeStyle = signal;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.arc(x, y, r + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.font = `${i === focus ? 13 : 11}px ${mono}`;
        ctx.fillStyle = i === focus ? ink : muted;
        // Labels near the right edge flip to the node's left so they never clip.
        const flip = x + r + 5 + ctx.measureText(n.label).width > width - 6;
        ctx.textAlign = flip ? "right" : "left";
        ctx.fillText(n.label, flip ? x - r - 5 : x + r + 5, y + 4);
        ctx.textAlign = "left";
      });

      // Builds that used the focused skill.
      if (focus >= 0) {
        const n = nodes[focus];
        const lines = n.used.length ? [`used in ${n.used.length} build${n.used.length > 1 ? "s" : ""}:`, ...n.used] : ["not linked to a listed build yet"];
        ctx.font = `11px ${mono}`;
        ctx.textAlign = "left";
        lines.forEach((line, k) => {
          ctx.globalAlpha = k === 0 ? 0.7 : 1;
          ctx.fillStyle = k === 0 ? muted : signal;
          ctx.fillText(line, 12, height - 14 - (lines.length - 1 - k) * 16);
        });
      }
      ctx.globalAlpha = 1;
      if (visible && !reduced) raf = requestAnimationFrame(draw);
    };

    const pick = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      let best = -1;
      let bestD = HIT * HIT;
      nodes.forEach((n, i) => {
        const d = (n.x - px) ** 2 + (n.y - py) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return best;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      hover = pick(e);
      canvas.style.cursor = hover >= 0 ? "pointer" : "default";
      if (reduced) draw(performance.now());
    };
    const onLeave = () => {
      hover = -1;
      if (reduced) draw(performance.now());
    };
    const onDown = (e: PointerEvent) => {
      const i = pick(e);
      pinned = i === pinned ? -1 : i;
      if (reduced) draw(performance.now());
    };

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !raf && !reduced) raf = requestAnimationFrame(draw);
    });
    io.observe(canvas);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    draw(performance.now());

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
    };
  }, [groups, projects]);

  return (
    <canvas
      ref={canvasRef}
      className="arsenal-graph"
      role="img"
      aria-label="Skill graph: skills grouped by area, linked when used together in a build. The full list follows."
    />
  );
}
