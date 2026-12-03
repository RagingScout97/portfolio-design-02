import { SkillGraph } from "@/features/arsenal/SkillGraph";
import { getContent } from "@/lib/content";

/**
 * 05 / ARSENAL — the skill set as a graph: skills cluster by group and link when
 * they were used together in a build. No percentages, no meters.
 */
export async function ArsenalSection() {
  const { skills, projects } = await getContent();
  if (skills.length === 0) return null;

  return (
    <section id="arsenal" aria-label="Arsenal" className="arsenal-section page-grid relative z-10">
      <header className="arsenal-header">
        <p className="arsenal-code" aria-hidden>
          05
        </p>
        <h2 className="arsenal-title" data-glitch-hover>
          ARSENAL
        </h2>
        <p className="arsenal-lede">Linked when used together in a build. Hover a node.</p>
      </header>

      <SkillGraph
        groups={skills.map((g) => ({ id: g.id, label: g.label, items: g.items }))}
        projects={projects.map((p) => ({ name: p.name, tech: p.tech }))}
      />

      <dl className="arsenal-list">
        {skills.map((group) => (
          <div key={group.id} className="arsenal-list__group">
            <dt>{group.label}</dt>
            <dd>{group.items.join(" / ")}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
