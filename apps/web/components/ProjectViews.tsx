import { site } from "../../../site/config";
import type { ProjectSummary } from "../lib/projects";
import AsciiArt from "./AsciiArt";
import Scramble from "./Scramble";

const names = (tags: { name: string }[]) => tags.map((t) => t.name).join(" / ");

function CardArt({ project }: { project: ProjectSummary }) {
  if (!project.art)
    return (
      <img className="card-photo" src={project.thumb} alt="" loading="lazy" decoding="async" />
    );
  // Without a photo to swap to, the art animates while on screen.
  const photo = site.cards === "cycle" ? project.thumb : undefined;
  return <AsciiArt {...project.art} photo={photo} mode={photo ? "hover" : "visible"} />;
}

/** Cards, numbered by their place in the full project list. */
export function Gallery({ projects, all }: { projects: ProjectSummary[]; all: ProjectSummary[] }) {
  return (
    <ul className="gallery">
      {projects.map((p) => (
        <li key={p.id}>
          <a className="card" href={`/${p.slug}`} data-art-host>
            <div className="card-art">
              <CardArt project={p} />
              <span className="card-index" aria-hidden="true">
                {String(all.indexOf(p) + 1).padStart(2, "0")}
              </span>
            </div>
            <div className="card-meta">
              <Scramble text={p.code} />
              <span className={`status status-${p.status}`}>{p.statusLabel}</span>
            </div>
            <h3>{p.title}</h3>
            <p>{p.summary}</p>
            <div className="card-foot">
              <span>{names(p.disciplines)}</span>
              <span>
                {p.date} <span aria-hidden="true">↗</span>
              </span>
            </div>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** One row per project, newest first. */
export function Index({ projects }: { projects: ProjectSummary[] }) {
  const newest = projects.toSorted((a, b) => (b.entryDate ?? "").localeCompare(a.entryDate ?? ""));
  return (
    <ol className="index-list">
      <li className="index-head" aria-hidden="true">
        <span />
        <span>ID</span>
        <span>Project</span>
        <span>Discipline</span>
        <span>Status</span>
        <span>Date</span>
      </li>
      {newest.map((p) => (
        <li key={p.id}>
          <a href={`/${p.slug}`} className="index-row" data-art-host>
            <div className="thumb">
              {p.thumb ? (
                <img src={p.thumb} alt="" loading="lazy" decoding="async" width={88} height={59} />
              ) : (
                p.art && <AsciiArt {...p.art} />
              )}
            </div>
            <span className="mono">
              <Scramble text={p.code} />
            </span>
            <span className="index-title">
              <strong>{p.title}</strong>
              <span>{p.summary}</span>
            </span>
            <span className="mono small">{names(p.disciplines)}</span>
            <span className={`status status-${p.status}`}>{p.statusLabel}</span>
            <span className="mono small">{p.date}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
