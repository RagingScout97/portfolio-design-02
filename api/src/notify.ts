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
      .then((res) => {
        if (!res.ok) console.warn(`[notify] revalidate returned ${res.status}`);
      })
      .catch((err: unknown) => console.warn(`[notify] revalidate failed: ${String(err)}`));
  };
}
