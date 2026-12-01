"use client";

import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useRef } from "react";

import { triggerGlitch } from "@/features/glitch/glitchController";
import { cn } from "@/lib/cn";
import { getPrefersReducedMotion } from "@/lib/motion";

const INTERFERENCE_RADIUS = 88;
const MAX_OFFSET_PX = 3;

type HeroTypographyProps = {
  className?: string;
};

type WordSpec = {
  text: string;
  className: string;
  accent?: boolean;
};

/** Corrupted spellings flashed by the hover glitch. */
const CORRUPT: Record<string, string[]> = {
  RAGING: ["R4G!NG", "RΛGING", "RAG1NG", "RΔG|NG"],
  SCOUT: ["SC0UT", "5COUT", "SCΘUT", "SC_UT"],
  "97": ["9Z", "#7", "9/", "∂7"],
};

const WORDS: WordSpec[] = [
  { text: "RAGING", className: "hero-word hero-word--raging" },
  { text: "SCOUT", className: "hero-word hero-word--scout" },
  { text: "97", className: "hero-word hero-word--97", accent: true },
];

function clearChar(el: HTMLSpanElement): void {
  el.style.transform = "";
  el.style.color = "";
  el.style.webkitTextStroke = "";
  delete el.dataset.hot;
}

/**
 * Enormous editorial mark with LOCAL pointer interference.
 * Idle = clean. Effects write via DOM — no per-frame React state.
 */
export function RootHeroTypography({ className }: HeroTypographyProps) {
  const fieldRef = useRef<HTMLHeadingElement>(null);
  const coordRef = useRef<HTMLSpanElement>(null);
  const errorRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef(0);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const finePointerRef = useRef(false);

  useEffect(() => {
    finePointerRef.current =
      window.matchMedia("(pointer: fine)").matches &&
      !getPrefersReducedMotion();

    if (getPrefersReducedMotion()) {
      return;
    }

    const field = fieldRef.current;
    const scout = field?.querySelector<HTMLSpanElement>(
      '[data-hero-word="SCOUT"]',
    );
    const errorEl = errorRef.current;

    const t = window.setTimeout(() => {
      triggerGlitch(scout ?? null, {
        durationMs: 200,
        overlayText: "SC0UT",
      });
      if (errorEl) {
        errorEl.dataset.flash = "1";
        window.setTimeout(() => {
          delete errorEl.dataset.flash;
        }, 280);
      }
    }, 90);

    return () => window.clearTimeout(t);
  }, []);

  const applyInterference = useCallback(() => {
    rafRef.current = 0;
    const field = fieldRef.current;
    if (!field) {
      return;
    }

    const chars = field.querySelectorAll<HTMLSpanElement>("[data-hero-char]");
    const pointer = pointerRef.current;

    if (!pointer) {
      chars.forEach(clearChar);
      return;
    }

    chars.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = pointer.x - cx;
      const dy = pointer.y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist >= INTERFERENCE_RADIUS) {
        clearChar(el);
        return;
      }

      const t = 1 - dist / INTERFERENCE_RADIUS;
      const offset = (dx === 0 ? 1 : -Math.sign(dx)) * t * MAX_OFFSET_PX;
      const sliceY = -Math.sign(dy || 1) * t * 1.2;

      el.dataset.hot = "1";
      el.style.transform = `translate(${offset.toFixed(2)}px, ${sliceY.toFixed(2)}px)`;

      if (t > 0.55) {
        el.style.color = "transparent";
        el.style.webkitTextStroke = "1px var(--foreground)";
      } else if (t > 0.25) {
        el.style.color = "var(--signal)";
        el.style.webkitTextStroke = "";
      } else {
        el.style.color = "";
        el.style.webkitTextStroke = "";
      }
    });
  }, []);

  const schedule = useCallback(() => {
    if (rafRef.current) {
      return;
    }
    rafRef.current = window.requestAnimationFrame(applyInterference);
  }, [applyInterference]);

  const onPointerMove = (event: ReactPointerEvent<HTMLHeadingElement>) => {
    if (!finePointerRef.current) {
      return;
    }

    const root = fieldRef.current;
    if (!root) {
      return;
    }

    const bounds = root.getBoundingClientRect();
    pointerRef.current = { x: event.clientX, y: event.clientY };

    if (coordRef.current) {
      const lx = Math.round(event.clientX - bounds.left);
      const ly = Math.round(event.clientY - bounds.top);
      coordRef.current.textContent = `X:${String(lx).padStart(4, "0")} Y:${String(ly).padStart(4, "0")}`;
    }

    schedule();
  };

  const onPointerLeave = () => {
    pointerRef.current = null;
    if (coordRef.current) {
      coordRef.current.textContent = "X:---- Y:----";
    }
    schedule();
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLHeadingElement>) => {
    if (event.pointerType !== "touch" || getPrefersReducedMotion()) {
      return;
    }

    pointerRef.current = { x: event.clientX, y: event.clientY };
    schedule();
    window.setTimeout(() => {
      pointerRef.current = null;
      schedule();
    }, 180);
  };

  return (
    <div className={cn("hero-type-block", className)}>
      <div className="hero-type-meta" aria-hidden>
        <span ref={coordRef} className="type-micro text-foreground-dim">
          X:---- Y:----
        </span>
        <span
          ref={errorRef}
          className="hero-error-flash type-micro text-error"
        >
          ERR.SLICE // 0x97
        </span>
      </div>

      <h1
        ref={fieldRef}
        className="hero-type-field"
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerDown={onPointerDown}
      >
        <span className="sr-only">RAGINGSCOUT97</span>
        {WORDS.map((word) => (
          <span
            key={word.text}
            className={word.className}
            data-hero-word={word.text}
            aria-hidden
            onPointerEnter={(e) => {
              const options = CORRUPT[word.text] ?? [word.text];
              triggerGlitch(e.currentTarget, {
                durationMs: 260,
                overlayText: options[Math.floor(Math.random() * options.length)],
              });
            }}
          >
            {word.text.split("").map((char, index) => (
              <span
                key={`${word.text}-${index}`}
                data-hero-char
                className={cn("hero-char", word.accent && "hero-char--accent")}
              >
                {char}
              </span>
            ))}
          </span>
        ))}
      </h1>
    </div>
  );
}
