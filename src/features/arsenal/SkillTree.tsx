"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { SkillDetail } from "@/types/skills";

type Group = { id: string; label: string; items: string[]; details?: SkillDetail[] };
type Build = { name: string; tech: string[] };

type Props = { root: string; groups: Group[]; projects: Build[] };

/** Below this width per branch, the tree folds into an indented (file-tree) layout. */
const MIN_BRANCH_PX = 150;

const key = (s: string) => s.trim().toLowerCase();

/**
 * 05 / ARSENAL as a skill tree: the handle is the root, each group a branch, each skill a leaf.
 * Branches grow in when the tree scrolls into view. Hover / focus / tap a leaf to light its path
 * and see which listed builds used it (counts come from the Builds data — nothing invented).
 */
export function SkillTree({ root, groups, projects }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const groupRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [wires, setWires] = useState<{ d: string; group: number }[]>([]);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [wide, setWide] = useState(true);
  const [grown, setGrown] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);

  // Which builds used each skill, and which skills were used alongside it.
  const usage = useMemo(() => {
    const builds = new Map<string, string[]>();
    const pairs = new Map<string, Set<string>>();
    for (const p of projects) {
      const tech = [...new Set(p.tech.map(key))];
      for (const t of tech) {
        builds.set(t, [...(builds.get(t) ?? []), p.name]);
        const set = pairs.get(t) ?? new Set<string>();
        tech.forEach((o) => o !== t && set.add(o));
        pairs.set(t, set);
      }
    }
    return { builds, pairs };
  }, [projects]);

  // Owner-written notes per skill (admin → Skills → Details).
  const notes = useMemo(() => {
    const m = new Map<string, SkillDetail>();
    groups.forEach((g) => g.details?.forEach((d) => d.skill.trim() && m.set(key(d.skill), d)));
    return m;
  }, [groups]);

  const groupOf = useMemo(() => {
    const m = new Map<string, number>();
    groups.forEach((g, gi) => g.items.forEach((item) => m.has(key(item)) || m.set(key(item), gi)));
    return m;
  }, [groups]);

  const active = hover ?? pinned;
  const activeGroup = active ? (groupOf.get(active) ?? -1) : -1;
  const paired = active ? usage.pairs.get(active) : undefined;

  // Layout mode + root→branch wires, measured from the DOM so text stays real HTML.
  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    const rootEl = rootRef.current;
    if (!wrap || !rootEl) return;
    const w = wrap.clientWidth;
    const isWide = groups.length > 0 && w / groups.length >= MIN_BRANCH_PX;
    setWide(isWide);
    setBox({ w, h: wrap.clientHeight });
    if (!isWide) return setWires([]);
    const base = wrap.getBoundingClientRect();
    const r = rootEl.getBoundingClientRect();
    const rx = r.left + r.width / 2 - base.left;
    const ry = r.bottom - base.top;
    const next: { d: string; group: number }[] = [];
    groupRefs.current.forEach((el, group) => {
      if (!el) return;
      const g = el.getBoundingClientRect();
      const gx = g.left + 6 - base.left; // the branch's trunk runs down the node's left edge
      const gy = g.top - base.top;
      const mid = ry + (gy - ry) * 0.55;
      next.push({ d: `M ${rx} ${ry} C ${rx} ${mid}, ${gx} ${mid}, ${gx} ${gy}`, group });
    });
    setWires(next);
  }, [groups.length]);

  useLayoutEffect(() => {
    measure();
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    // Webfonts change label widths after first paint.
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure, wide]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setGrown(true);
          io.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    io.observe(wrap);
    return () => io.disconnect();
  }, []);

  // Tap outside the tree clears a pinned leaf.
  useEffect(() => {
    if (!pinned) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setPinned(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [pinned]);

  const detail = (() => {
    if (!active) return null;
    const label = groups.flatMap((g) => g.items).find((i) => key(i) === active) ?? active;
    const used = usage.builds.get(active) ?? [];
    return { label, used, note: notes.get(active) };
  })();

  let leafIndex = 0;

  return (
    <div
      ref={wrapRef}
      className="skilltree"
      data-mode={wide ? "wide" : "list"}
      data-grown={grown || undefined}
      data-active={active ? "" : undefined}
      style={{ ["--branches" as string]: groups.length }}
    >
      <svg className="skilltree__wires" width={box.w} height={box.h} aria-hidden focusable="false">
        {wires.map((w) => (
          <path
            key={w.group}
            d={w.d}
            pathLength={1}
            className={w.group === activeGroup ? "is-active" : undefined}
            style={{ ["--d" as string]: `${w.group * 70}ms` }}
          />
        ))}
      </svg>

      <span ref={rootRef} className="skilltree__root">
        <span className="skilltree__dot" aria-hidden />
        {root}
      </span>

      <ul className="skilltree__branches" aria-label="Skill tree">
        {groups.map((group, gi) => (
          <li
            key={group.id}
            className={gi === activeGroup ? "skilltree__branch is-active" : "skilltree__branch"}
            style={{ ["--d" as string]: `${gi * 70}ms` }}
          >
            <span
              ref={(el) => {
                groupRefs.current[gi] = el;
              }}
              className="skilltree__group"
            >
              <span className="skilltree__dot" aria-hidden />
              {group.label}
              <span className="skilltree__count" aria-hidden>
                {group.items.length}
              </span>
            </span>
            <ul className="skilltree__leaves" aria-label={group.label}>
              {group.items.map((item) => {
                const k = key(item);
                const used = usage.builds.get(k)?.length ?? 0;
                const i = leafIndex++;
                const cls = [
                  "skilltree__leaf",
                  k === active && "is-active",
                  paired?.has(k) && "is-paired",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <li key={item} className="skilltree__leaf-row" style={{ ["--i" as string]: i }}>
                    <button
                      type="button"
                      className={cls}
                      aria-pressed={pinned === k}
                      aria-describedby={k === active ? "skilltree-detail" : undefined}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(k)}
                      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(null)}
                      onFocus={() => setHover(k)}
                      onBlur={() => setHover(null)}
                      onClick={() => setPinned((p) => (p === k ? null : k))}
                    >
                      {item}
                      {used > 0 && (
                        <span className="skilltree__used" title={`Used in ${used} listed build${used > 1 ? "s" : ""}`}>
                          {used}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      <div id="skilltree-detail" className="skilltree__detail" aria-live="polite">
        {detail ? (
          <>
            <p className="skilltree__detail-head">
              <span className="skilltree__detail-name">{detail.label}</span>
              {detail.note?.level ? <span className="skilltree__detail-level">{detail.note.level}</span> : null}
            </p>
            {detail.note?.note ? <p className="skilltree__detail-note">{detail.note.note}</p> : null}
            {detail.used.length > 0 ? (
              <p className="skilltree__detail-used">
                <span className="skilltree__detail-key">BUILDS</span> {detail.used.join(" · ")}
              </p>
            ) : detail.note ? null : (
              <p className="skilltree__detail-used">Not in a listed build yet.</p>
            )}
          </>
        ) : (
          <p className="skilltree__detail-hint">Hover or tap a skill to see where and how it was used.</p>
        )}
      </div>
    </div>
  );
}
