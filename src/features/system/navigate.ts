import { getPrefersReducedMotion } from "@/lib/motion";

let glide = 0;

/**
 * Snappy eased glide to a y position (≤ ~700ms whatever the distance).
 * Steps with behavior "instant" so the global CSS smooth-scroll doesn't fight it.
 * Any wheel/touch/key input cancels it so the user stays in control.
 */
function glideTo(top: number) {
  cancelAnimationFrame(glide);
  const from = window.scrollY;
  const dist = top - from;
  if (Math.abs(dist) < 2) return;
  const duration = Math.min(700, 280 + Math.abs(dist) * 0.12);
  const start = performance.now();
  const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

  const stop = () => {
    cancelAnimationFrame(glide);
    window.removeEventListener("wheel", stop);
    window.removeEventListener("touchstart", stop);
    window.removeEventListener("keydown", stop);
  };
  window.addEventListener("wheel", stop, { passive: true, once: true });
  window.addEventListener("touchstart", stop, { passive: true, once: true });
  window.addEventListener("keydown", stop, { once: true });

  const step = (now: number) => {
    const p = Math.min(1, (now - start) / duration);
    window.scrollTo({ top: from + dist * ease(p), behavior: "instant" });
    if (p < 1) glide = requestAnimationFrame(step);
    else stop();
  };
  glide = requestAnimationFrame(step);
}

/**
 * Scroll to a homepage section by id and sync the URL hash.
 * Uses existing #section anchors — no separate routes.
 */
export function scrollToModule(id: string): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  const element = document.getElementById(id);
  if (!element) {
    return false;
  }

  const top = element.getBoundingClientRect().top + window.scrollY;
  if (getPrefersReducedMotion()) window.scrollTo({ top, behavior: "instant" });
  else glideTo(top);

  const nextHash = `#${id}`;
  if (window.location.hash !== nextHash) {
    window.history.replaceState(null, "", nextHash);
  }

  return true;
}

/** Resolve hash to a section id without the leading #. */
export function getHashModuleId(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  const hash = window.location.hash.replace(/^#/, "").trim();
  return hash || null;
}
