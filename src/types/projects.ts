export type Project = {
  id: string;
  index: string;
  name: string;
  year: string;
  statement: string;
  tech: string[];
  /** Source / primary link (e.g. the GitHub repo). */
  href?: string;
  /** Live demo or deployed site, when there is one. */
  demo?: string;
  /** Where the entry came from: imported from GitHub, or added by hand. */
  source?: "github" | "manual";
};
