import { cache } from "react";

import { education } from "@/data/education";
import { experienceContent } from "@/data/experience";
import { activityHistory, employmentHistory } from "@/data/history";
import { identityContent, personalInterests } from "@/data/identity";
import { navigation } from "@/data/navigation";
import { profile } from "@/data/profile";
import { projects } from "@/data/projects";
import { skills } from "@/data/skills";
import { social } from "@/data/social";
import type { SiteContent } from "@/types/content";

/** Cache tag for everything fetched from the content API. */
export const CONTENT_TAG = "content";

/** Public URL of the content API (not a secret). Used on Vercel when CONTENT_API_URL is unset. */
export const DEFAULT_CONTENT_API_URL = "https://portfolio-api.ragingscout97.in";

/** Safety net: even without an on-demand revalidate, content is re-checked at most once a minute. */
const REVALIDATE_SECONDS = 60;

/** The typed data in src/data — the seed for the API and the fallback when it is unavailable. */
export const fallbackContent: SiteContent = {
  profile,
  identity: identityContent,
  interests: personalInterests,
  experience: experienceContent,
  history: { employment: employmentHistory, activity: activityHistory },
  education,
  navigation,
  projects,
  skills,
  social,
};

function merge(sections: Partial<SiteContent> | undefined): SiteContent {
  // Section-by-section: anything the API has not got yet comes from src/data.
  const content = { ...fallbackContent, ...sections };
  // BUILDS / ARSENAL unlock themselves once they have content (no separate toggle needed).
  const hasContent: Record<string, boolean> = {
    builds: content.projects.length > 0,
    arsenal: content.skills.length > 0,
  };
  return {
    ...content,
    navigation: content.navigation.map((item) =>
      item.id in hasContent ? { ...item, available: item.available || hasContent[item.id] } : item,
    ),
  };
}

/**
 * Site content, read from the content API (on the phone, via Cloudflare Tunnel)
 * and cached by Next until the API calls /api/revalidate after an admin edit.
 *
 * - No CONTENT_API_URL, local dev, or the API unreachable during `next build`
 *   → src/data, so deploys never depend on the phone being up.
 * - API unreachable during a background refresh in production → throw, so Next
 *   keeps serving the last good page instead of reverting to src/data.
 */
export const getContent = cache(async (): Promise<SiteContent> => {
  const base = process.env.CONTENT_API_URL || (process.env.VERCEL ? DEFAULT_CONTENT_API_URL : undefined);
  if (!base) return merge(undefined);

  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/content`, {
      next: { tags: [CONTENT_TAG], revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`content API responded ${res.status}`);
    const body = (await res.json()) as { sections?: Partial<SiteContent> };
    return merge(body.sections);
  } catch (err) {
    const tolerant =
      process.env.NODE_ENV !== "production" ||
      process.env.NEXT_PHASE === "phase-production-build";
    if (!tolerant) throw err;
    console.warn(`[content] using src/data fallback: ${String(err)}`);
    return merge(undefined);
  }
});
