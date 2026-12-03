/**
 * `portfolio.json` — an optional file in the root of a GitHub repo that tells the admin's
 * "Import from GitHub" how to show that repo on the site. Every field is optional; anything
 * missing falls back to the repo's own GitHub data. Template: templates/portfolio.json.
 */
import { z } from "zod";

export const MANIFEST_FILE = "portfolio.json";

const link = z
  .string()
  .max(500)
  .refine((v) => /^https?:\/\//i.test(v), "must start with http(s)://");

export const manifestSchema = z.object({
  /** Display name (default: repo name with dashes as spaces). */
  name: z.string().trim().min(1).max(200).optional(),
  /** Year shown on the row (default: the year the repo was created). */
  year: z.string().trim().max(200).optional(),
  /** One or two sentences for the site (default: the repo description). */
  statement: z.string().trim().max(4000).optional(),
  /** Stack, in the order to show it (default: GitHub language + topics). */
  tech: z.array(z.string().trim().min(1).max(200)).max(100).optional(),
  /** Live demo / deployed URL (default: the repo's "Website" field). */
  demo: link.optional(),
  /** Set false to keep this repo out of the import list. */
  show: z.boolean().optional(),
});

export type Manifest = z.infer<typeof manifestSchema>;

export type ManifestResult =
  | { state: "none" }
  | { state: "ok"; data: Manifest }
  | { state: "invalid"; error: string };

/** Reads `portfolio.json` from the repo's default branch (raw host: no API rate limit). */
export async function fetchManifest(fullName: string): Promise<ManifestResult> {
  let res: Response;
  try {
    res = await fetch(`https://raw.githubusercontent.com/${fullName}/HEAD/${MANIFEST_FILE}`, { cache: "no-store" });
  } catch {
    return { state: "none" };
  }
  if (!res.ok) return { state: "none" };
  let json: unknown;
  try {
    json = JSON.parse(await res.text());
  } catch {
    return { state: "invalid", error: `${MANIFEST_FILE} is not valid JSON` };
  }
  const parsed = manifestSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { state: "invalid", error: `${issue.path.join(".") || MANIFEST_FILE}: ${issue.message}` };
  }
  return { state: "ok", data: parsed.data };
}
