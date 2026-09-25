/**
 * Helpers for respecting prefers-reduced-motion.
 * Wire these into animations when motion is added (e.g. GSAP / scroll transforms).
 */

export function getPrefersReducedMotion(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function subscribePrefersReducedMotion(
  onChange: (prefersReduced: boolean) => void,
): () => void {
  const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const handleChange = () => {
    onChange(mediaQuery.matches);
  };

  mediaQuery.addEventListener("change", handleChange);

  return () => {
    mediaQuery.removeEventListener("change", handleChange);
  };
}
