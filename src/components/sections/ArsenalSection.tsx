import { getContent } from "@/lib/content";

/**
 * 05 / ARSENAL — capability index. Plain named groups; no levels, bars or meters.
 */
export async function ArsenalSection() {
  const { skills } = await getContent();
  const groups = skills.filter((group) => group.items.length > 0);
  if (groups.length === 0) return null;

  return (
    <section id="arsenal" aria-label="Arsenal" className="arsenal-section page-grid relative z-10">
      <header className="section-head">
        <p className="section-head__code" aria-hidden>
          05
        </p>
        <h2 className="section-head__title" data-glitch-hover>
          ARSENAL
        </h2>
        <p className="section-head__lede">What I reach for.</p>
      </header>

      <dl className="arsenal-groups">
        {groups.map((group) => (
          <div key={group.id} className="arsenal-group">
            <dt className="arsenal-group__label">{group.label}</dt>
            <dd className="arsenal-group__items">
              <ul>
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
