import type { SectionKey } from "./schemas.ts";

/**
 * Tells the public site that content changed so Vercel refreshes its cached copy.
 * Fire-and-forget: a failure is logged, never surfaced to the admin save.
 */
export function createRevalidateNotifier(url: string | undefined, secret: string | undefined) {
  if (!url || !secret) {
    console.warn("[notify] SITE_REVALIDATE_URL / REVALIDATE_SECRET not set — site will not auto-refresh");
    return () => {};
  }
  return (sections: SectionKey[]) => {
    fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ sections }),
      signal: AbortSignal.timeout(10_000),
    })
      .then(async (res) => {
        if (!res.ok) return console.warn(`[notify] revalidate returned ${res.status}`);
        // Stale-while-revalidate: the first visit after a change still gets the old page
        // and triggers the re-render. Make that first visit ourselves.
        await new Promise((r) => setTimeout(r, 1000));
        await fetch(new URL("/", url), { signal: AbortSignal.timeout(20_000) });
      })
      .catch((err: unknown) => console.warn(`[notify] revalidate failed: ${String(err)}`));
  };
}
