import { createHash, timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";

import { CONTENT_TAG } from "@/lib/content";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Called by the content API after an admin save. Marks cached content stale;
 * the next visit re-renders the page with fresh data (stale-while-revalidate).
 */
export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const given = request.headers.get("x-revalidate-secret");
  if (!secret || !given || !timingSafeEqual(digest(given), digest(secret))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  revalidateTag(CONTENT_TAG, "max");
  return Response.json({ revalidated: true, now: Date.now() });
}
