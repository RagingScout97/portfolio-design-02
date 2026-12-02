/**
 * Writes server/seed/content.json from the site's current typed data (src/data).
 * The API imports this on first boot, so the database starts with exactly
 * what the site shows today — nothing invented.
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { education } from "../../src/data/education.ts";
import { experienceContent } from "../../src/data/experience.ts";
import { activityHistory, employmentHistory } from "../../src/data/history.ts";
import { identityContent, personalInterests } from "../../src/data/identity.ts";
import { navigation } from "../../src/data/navigation.ts";
import { profile } from "../../src/data/profile.ts";
import { projects } from "../../src/data/projects.ts";
import { skills } from "../../src/data/skills.ts";
import { social } from "../../src/data/social.ts";
import { sectionSchemas, type SectionKey } from "../src/schemas.ts";

const content: Record<SectionKey, unknown> = {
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

for (const [key, value] of Object.entries(content)) {
  const result = sectionSchemas[key as SectionKey].safeParse(value);
  if (!result.success) {
    console.error(`[seed] ${key} does not match its schema:`);
    for (const issue of result.error.issues) console.error(`  ${issue.path.join(".")}: ${issue.message}`);
    process.exit(1);
  }
}

const out = resolve(import.meta.dirname, "../seed/content.json");
writeFileSync(out, JSON.stringify(content, null, 2) + "\n");
console.log(`[seed] wrote ${out}`);
