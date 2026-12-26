import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ArticleContent from "../../../../shared/ArticleContent";
import { headings, safeUrl } from "../../../../shared/content";
import AsciiArt from "../../components/AsciiArt";
import PixelReveal from "../../components/PixelReveal";
import Toc from "../../components/Toc";
import { posts } from "../../content";
import { responsive } from "../../lib/images";
import { findPost, projectSummaries, type ProjectSummary } from "../../lib/projects";
import { resourcesOf, type Resource } from "../../lib/resources";

const MAX_RESOURCES = 8;
type Params = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const p = findPost((await params).slug);
  const text = { title: p?.title, description: p?.summary };
  return { ...text, openGraph: { ...text, images: p?.cover ? [p.cover] : [] } };
}

function Breadcrumb({ project, title }: { project?: ProjectSummary; title: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <span aria-hidden="true">/</span>
      {project && (
        <>
          <a href="/#projects">Projects</a>
          <span aria-hidden="true">/</span>
        </>
      )}
      <span aria-current="page">{project?.code ?? title}</span>
    </nav>
  );
}

function Spec({ project, reading }: { project: ProjectSummary; reading: string }) {
  return (
    <dl className="spec">
      <div>
        <dt>Date</dt>
        <dd>{project.date}</dd>
      </div>
      <div>
        <dt>Discipline</dt>
        <dd>
          {project.disciplines.map((tag, i) => (
            <span key={tag.id}>
              {i > 0 && " / "}
              <a href={`/?tag=${encodeURIComponent(tag.id)}#projects`}>{tag.name}</a>
            </span>
          ))}
          {!project.disciplines.length && "—"}
        </dd>
      </div>
      <div>
        <dt>Reading</dt>
        <dd>{reading}</dd>
      </div>
      <div>
        <dt>Figures</dt>
        <dd>{project.figures}</dd>
      </div>
    </dl>
  );
}

function Resources({ items }: { items: Resource[] }) {
  if (!items.length) return null;
  return (
    <div className="resources">
      <p className="label">Resources</p>
      <ul>
        {items.slice(0, MAX_RESOURCES).map((r) => (
          <li key={r.href}>
            <a href={r.href} rel="noreferrer">
              <span className="res-kind">{r.kind}</span>
              <span className="res-label">{r.label}</span>
              <span aria-hidden="true">↗</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cover({ url, title }: { url: string; title: string }) {
  const { src = url, srcSet, width, height } = responsive(url);
  // The cover is at most 620px tall, so its width follows from the image's shape.
  const shown = width && height && Math.min(1376, Math.round((620 * width) / height));
  return (
    <figure className="cover">
      <PixelReveal
        src={src}
        srcSet={srcSet}
        sizes={shown ? `min(100vw, ${shown}px)` : "100vw"}
        alt={`Cover image: ${title}`}
        width={width}
        height={height}
      />
    </figure>
  );
}

function Pager({ project }: { project: ProjectSummary }) {
  const index = projectSummaries.indexOf(project);
  const previous = projectSummaries[index - 1];
  const next = projectSummaries[index + 1];
  return (
    <nav className="pager" aria-label="More projects">
      {previous ? (
        <a href={`/${previous.slug}`} className="pager-prev">
          <span className="label">← Previous · {previous.code}</span>
          <span>{previous.title}</span>
        </a>
      ) : (
        <span />
      )}
      <a href="/#projects" className="pager-all">
        <span className="label">All projects</span>
      </a>
      {next ? (
        <a href={`/${next.slug}`} className="pager-next">
          <span className="label">{next.code} · Next →</span>
          <span>{next.title}</span>
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}

export default async function Article({ params }: Params) {
  const p = findPost((await params).slug);
  if (!p) notFound();
  const project = projectSummaries.find((s) => s.id === p.id);
  const toc = headings(p.blocks).filter((h) => h.title.trim());
  const cover = safeUrl(p.cover, true);
  return (
    <article className={`doc wrap ${project ? "is-project" : "is-page"}`}>
      <Breadcrumb project={project} title={p.title} />
      <header className={`doc-head ${project?.art ? "has-art" : ""}`}>
        <div className="doc-head-text">
          {project && (
            <p className="doc-kicker">
              <span>{project.code}</span>
              <span className={`status status-${project.status}`}>{project.statusLabel}</span>
            </p>
          )}
          <h1>{p.title}</h1>
          {p.summary && <p className="lede">{p.summary}</p>}
          {project && (
            <Spec project={project} reading={p.blocks.length ? `${project.minutes} min` : "—"} />
          )}
          <Resources items={resourcesOf(p.blocks)} />
        </div>
        {project?.art && (
          <div className="doc-head-art" data-art-host>
            <AsciiArt {...project.art} mode="visible" />
            <p className="art-caption">{project.art.label}</p>
          </div>
        )}
      </header>
      {cover && <Cover url={cover} title={p.title} />}
      <div className={`doc-body ${toc.length >= 3 ? "has-toc" : ""}`}>
        <Toc items={toc} />
        {p.blocks.length ? (
          <div className="prose">
            <ArticleContent blocks={p.blocks} image={responsive} />
          </div>
        ) : (
          <div className="prose pending">
            <p className="label">Writeup pending</p>
            <p>The full writeup for this project is still to come. {p.summary}</p>
          </div>
        )}
      </div>
      {project && <Pager project={project} />}
    </article>
  );
}
