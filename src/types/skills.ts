/** Optional detail for one skill, shown when it is hovered / tapped in the Arsenal tree. */
export type SkillDetail = {
  /** Must match an entry in `items` (case-insensitive). */
  skill: string;
  /** Free text, e.g. "Working knowledge", "Daily driver". No percentages. */
  level?: string;
  /** A sentence or two: where you used it, what you did with it. */
  note: string;
};

export type SkillGroup = {
  id: string;
  label: string;
  items: string[];
  details?: SkillDetail[];
};
