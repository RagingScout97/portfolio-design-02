import { getContent } from "@/lib/content";

/**
 * 04 / BUILDS — selected projects as an editorial index (not a card grid).
 * Entries come from the admin (Projects): imported from GitHub or added by hand.
 */
export async function BuildsSection() {
  const { projects } = await getContent();
  if (projects.length === 0) return null;

  return (
    <section id="builds" aria-label="Builds" className="builds-section page-grid relative z-10">
      <header className="section-head">
        <p className="section-head__code" aria-hidden>
          04
        </p>
        <h2 className="section-head__title" data-glitch-hover>
          BUILDS
        </h2>
        <p className="section-head__lede">Things I have built, in and out of work.</p>
      </header>

      <ol className="builds-list">
        {projects.map((project) => (
          <li key={project.id} className="build">
            <span className="build__index" aria-hidden>
              {project.index}
            </span>
            <div className="build__main">
              <h3 className="build__name">{project.name}</h3>
              <p className="build__statement">{project.statement}</p>
              {project.tech.length > 0 && (
                <p className="build__tech">
                  <span className="sr-only">Built with: </span>
                  {project.tech.join(" / ")}
                </p>
              )}
            </div>
            <div className="build__meta">
              <span className="build__year">{project.year}</span>
              {project.href && (
                <a className="build__link" href={project.href} target="_blank" rel="noopener noreferrer">
                  {project.source === "github" ? "SOURCE" : "LINK"} <span aria-hidden>↗</span>
                  <span className="sr-only"> ({project.name})</span>
                </a>
              )}
              {project.demo && (
                <a className="build__link" href={project.demo} target="_blank" rel="noopener noreferrer">
                  LIVE <span aria-hidden>↗</span>
                  <span className="sr-only"> ({project.name})</span>
                </a>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
