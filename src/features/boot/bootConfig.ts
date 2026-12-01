/** Boot / loading timing and bypass rules. */

/** Total loading budget (ms). Keep ≤ 1500. */
export const BOOT_DURATION_MS = 1400;

/** Assembly log streamed during loading — describes this site's own parts. */
export const BOOT_LOG = [
  "› alloc canvas.layers ×3",
  "› seed graph.creature (nodes ~780)",
  "› link edges k=3",
  "› wire glyphs → construction lines",
  "› mount rail 00—06",
  "› arm build crew (cursors)",
  "› load game: untangle",
  "› calibrate pointer.repel r=110",
  "› ready",
] as const;

/**
 * Bypass:
 * - URL: `?skipBoot=1`
 * - prefers-reduced-motion
 */
export function shouldSkipBoot(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  if (new URLSearchParams(window.location.search).get("skipBoot") === "1") {
    return true;
  }

  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
