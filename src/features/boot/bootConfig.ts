/** Boot / handshake timing and bypass rules. */

export const BOOT_SESSION_KEY = "r97-boot-seen";

/** Total handshake budget (ms). Keep ≤ 1500. */
export const BOOT_DURATION_MS = 1350;

export const BOOT_BEATS = {
  mark: 0,
  init: 180,
  identity: 480,
  systems: 780,
  cut: 1080,
  done: BOOT_DURATION_MS,
} as const;

/**
 * Development bypass:
 * - URL: `?skipBoot=1`
 * - Returning visit in the same tab session (sessionStorage)
 * - prefers-reduced-motion
 */
export function shouldSkipBoot(): boolean {
  if (typeof window === "undefined") {
    return true;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get("skipBoot") === "1") {
    return true;
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return true;
  }

  try {
    if (sessionStorage.getItem(BOOT_SESSION_KEY) === "1") {
      return true;
    }
  } catch {
    // sessionStorage may be blocked
  }

  return false;
}

export function markBootSeen(): void {
  try {
    sessionStorage.setItem(BOOT_SESSION_KEY, "1");
  } catch {
    // ignore
  }
}
