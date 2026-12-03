import { getContent } from "@/lib/content";

/**
 * 04 / BUILDS — selected projects as an editorial index (not a card grid).
 * Content is admin-editable; the section only renders when there is some.
 */
export async function BuildsSection() {
  const { projects } = await getContent();
  if (projects.length === 0) return null;

  return (
    <section id="builds" aria-label="Builds" className="builds-section page-grid relative z-10">
      <header className="builds-header">
        <p className="builds-code" aria-hidden>
          04
        </p>
        <h2 className="builds-title" data-glitch-hover>
          BUILDS
        </h2>
        <p className="builds-lede">{projects.length} selected builds.</p>
      </header>

      <ol className="builds-list">
        {projects.map((project) => {
          const body = (
            <>
              <span className="builds-row__index">{project.index}</span>
              <span className="builds-row__main">
                <span className="builds-row__name" data-glitch-hover>
                  {project.name}
                </span>
                <span className="builds-row__statement">{project.statement}</span>
                <span className="builds-row__tech">
                  {project.tech.map((t) => (
                    <span key={t} className="builds-row__chip">
                      {t}
                    </span>
                  ))}
                </span>
              </span>
              <span className="builds-row__meta">
                <span className="builds-row__year">{project.year}</span>
                {project.href ? (
                  <span className="builds-row__arrow" aria-hidden>
                    ↗
                  </span>
                ) : null}
              </span>
            </>
          );
          return (
            <li key={project.id} className="builds-row">
              {project.href ? (
                <a className="builds-row__link" href={project.href} target="_blank" rel="noopener noreferrer">
                  {body}
                </a>
              ) : (
                <div className="builds-row__link">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
