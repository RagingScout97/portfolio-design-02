import type { EducationEntry } from "@/types/education";
import type { ExperienceContent } from "@/types/experience";
import type { HistoryRecord } from "@/types/history";
import type { IdentityContent, PersonalInterests } from "@/types/identity";
import type { NavItem } from "@/types/navigation";
import type { Profile } from "@/types/profile";
import type { Project } from "@/types/projects";
import type { SkillGroup } from "@/types/skills";
import type { SocialLink } from "@/types/social";

/** All admin-editable content. Keys match the content API sections (server/src/schemas.ts). */
export type SiteContent = {
  profile: Profile;
  identity: IdentityContent;
  interests: PersonalInterests;
  experience: ExperienceContent;
  history: { employment: HistoryRecord[]; activity: HistoryRecord[] };
  education: EducationEntry[];
  navigation: NavItem[];
  projects: Project[];
  skills: SkillGroup[];
  social: SocialLink[];
};
