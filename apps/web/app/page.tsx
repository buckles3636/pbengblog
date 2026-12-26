import { site } from "../../../site/config";
import FieldCanvas from "../components/FieldCanvas";
import ProjectExplorer from "../components/ProjectExplorer";
import { lastActivity, projects } from "../content";
import Marked from "../components/Marked";
import { count, day } from "../lib/format";
import { projectSummaries } from "../lib/projects";

function span(dates: (string | undefined)[]) {
  const years = [...new Set(dates.flatMap((d) => (d ? [d.slice(0, 4)] : [])))].sort();
  if (years.length < 2) return years[0] ?? "—";
  return `${years[0]}–${years[years.length - 1]}`;
}

export default function Home() {
  const updated = lastActivity(projects)?.slice(0, 10);
  return (
    <>
      <section className={`intro wrap ${site.fieldCanvas ? "has-field" : ""}`}>
        <div className="intro-copy">
          <p className="eyebrow">{site.home.eyebrow}</p>
          <h1 className="display">{site.home.title}</h1>
          <p className="intro-text">
            <Marked text={site.home.intro} terms={site.home.mark ? [site.home.mark] : []} />
          </p>
          <dl className="stats">
            <div>
              <dt>Projects</dt>
              <dd>{count(projectSummaries.length)}</dd>
            </div>
            <div>
              <dt>Span</dt>
              <dd>{span(projectSummaries.map((p) => p.entryDate))}</dd>
            </div>
            {updated && (
              <div>
                <dt>Last updated</dt>
                <dd>
                  <time dateTime={updated}>{day(updated)}</time>
                </dd>
              </div>
            )}
          </dl>
        </div>
        {site.fieldCanvas && <FieldCanvas />}
      </section>
      <ProjectExplorer projects={projectSummaries} />
    </>
  );
}
