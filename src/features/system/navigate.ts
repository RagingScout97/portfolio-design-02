import { getPrefersReducedMotion } from "@/lib/motion";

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

  const behavior = getPrefersReducedMotion() ? "auto" : "smooth";
  element.scrollIntoView({ behavior, block: "start" });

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
