import {
  getPrefersReducedMotion,
  subscribePrefersReducedMotion,
} from "@/lib/motion";

export type GlitchOptions = {
  /** How long the active state stays on the element (ms). */
  durationMs?: number;
  /** Optional alternate text for the slice overlay. */
  overlayText?: string;
};

const DEFAULT_DURATION_MS = 220;
const COOLDOWN_MS = 600;

let reducedMotion = false;
let lastTriggerAt = 0;
let unsubscribeMotion: (() => void) | null = null;

function ensureMotionSubscription(): void {
  if (typeof window === "undefined" || unsubscribeMotion) {
    return;
  }

  reducedMotion = getPrefersReducedMotion();
  unsubscribeMotion = subscribePrefersReducedMotion((value) => {
    reducedMotion = value;
  });
}

/**
 * Controlled glitch trigger — applies a short CSS event to one element.
 * No continuous timers. No per-frame React state.
 */
export function triggerGlitch(
  element: HTMLElement | null,
  options: GlitchOptions = {},
): boolean {
  ensureMotionSubscription();

  if (!element || reducedMotion) {
    return false;
  }

  const now = performance.now();
  if (now - lastTriggerAt < COOLDOWN_MS) {
    return false;
  }

  lastTriggerAt = now;
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
  const overlayText =
    options.overlayText ?? element.dataset.glitchText ?? element.textContent ?? "";

  element.dataset.glitchText = overlayText;
  element.dataset.glitch = "active";

  window.setTimeout(() => {
    if (element.dataset.glitch === "active") {
      delete element.dataset.glitch;
    }
  }, durationMs);

  return true;
}
