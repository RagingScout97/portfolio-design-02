"use client";

import { useEffect } from "react";

import { triggerGlitch } from "@/features/glitch/glitchController";

/** Look-alike swaps used to corrupt text for a frame or two. */
const SWAP: Record<string, string[]> = {
  A: ["4", "Λ"],
  E: ["3", "Ξ"],
  I: ["1", "!", "|"],
  O: ["0", "Θ"],
  S: ["5", "$"],
  T: ["7", "†"],
  U: ["_", "Ц"],
  G: ["6"],
  N: ["И"],
  R: ["Я"],
  Y: ["¥"],
  L: ["1"],
  K: ["X"],
  P: ["Ρ"],
  X: ["×"],
};

function corrupt(text: string) {
  const chars = Array.from(text);
  let changed = false;
  const out = chars.map((ch) => {
    const options = SWAP[ch.toUpperCase()];
    if (options && Math.random() < 0.4) {
      changed = true;
      return options[Math.floor(Math.random() * options.length)];
    }
    return ch;
  });
  if (!changed) {
    const i = chars.findIndex((ch) => SWAP[ch.toUpperCase()]);
    if (i >= 0) out[i] = SWAP[chars[i].toUpperCase()][0];
  }
  return out.join("");
}

/**
 * One listener for the whole page: hovering any `[data-glitch-hover]` element
 * fires a short RGB-split glitch with a corrupted spelling of its text.
 * (Cooldown and reduced-motion handling live in glitchController.)
 */
export function GlitchHover() {
  useEffect(() => {
    let last: Element | null = null;
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element | null)?.closest<HTMLElement>("[data-glitch-hover]") ?? null;
      if (el && el !== last) {
        triggerGlitch(el, { durationMs: 240, overlayText: corrupt(el.textContent ?? "") });
      }
      last = el;
    };
    window.addEventListener("pointerover", onOver, { passive: true });
    return () => window.removeEventListener("pointerover", onOver);
  }, []);

  return null;
}
