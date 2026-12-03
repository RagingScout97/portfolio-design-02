import { SkillTree } from "@/features/arsenal/SkillTree";
import { getContent } from "@/lib/content";

/**
 * 05 / ARSENAL — the skill set as a tree: root → groups → skills.
 * Numbers on a leaf count the listed builds that used it; details are the owner's notes. No meters.
 */
export async function ArsenalSection() {
  const { skills, projects } = await getContent();
  const groups = skills.filter((g) => g.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <section id="arsenal" aria-label="Arsenal" className="arsenal-section page-grid relative z-10">
      <header className="arsenal-header">
        <p className="arsenal-code" aria-hidden>
          05
        </p>
        <h2 className="arsenal-title" data-glitch-hover>
          ARSENAL
        </h2>
        <p className="arsenal-lede">The skill tree. Hover a skill for where and how I&apos;ve used it.</p>
      </header>

      <SkillTree
        root="SKILLS"
        groups={groups.map((g) => ({ id: g.id, label: g.label, items: g.items, details: g.details }))}
        projects={projects.map((p) => ({ name: p.name, tech: p.tech }))}
      />
    </section>
  );
}
