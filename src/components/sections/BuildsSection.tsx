import { getContent } from "@/lib/content";

/**
 * 04 / BUILDS — selected projects as an editorial index (not a card grid).
 * The whole row opens the project's main link (source / repo); a LIVE button opens the demo
 * when there is one. Content is admin-editable; the section only renders when there is some.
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
          const isRepo = !!project.href && /github\.com/i.test(project.href);
          const demo = project.demo && project.demo !== project.href ? project.demo : undefined;
          return (
            <li key={project.id} className="builds-row">
              <div className={project.href ? "builds-row__link has-link" : "builds-row__link"}>
                <span className="builds-row__index">{project.index}</span>
                <span className="builds-row__main">
                  {project.href ? (
                    <a
                      className="builds-row__name builds-row__primary"
                      href={project.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-glitch-hover
                    >
                      {project.name}
                    </a>
                  ) : (
                    <span className="builds-row__name" data-glitch-hover>
                      {project.name}
                    </span>
                  )}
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
                    <span className="builds-row__tag" aria-hidden>
                      {isRepo ? "CODE" : "OPEN"} <span className="builds-row__arrow">↗</span>
                    </span>
                  ) : null}
                  {demo ? (
                    <a className="builds-row__live" href={demo} target="_blank" rel="noopener noreferrer">
                      <span className="builds-row__live-dot" aria-hidden />
                      LIVE <span aria-hidden>↗</span>
                      <span className="sr-only"> — {project.name}</span>
                    </a>
                  ) : null}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
