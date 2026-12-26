"use client";
import { useEffect, useMemo, useState } from "react";
import { PROJECT_STATUS_LABELS } from "../../../shared/content";
import type { ProjectSummary } from "../lib/projects";
import { Gallery, Index } from "./ProjectViews";

/** Filters live in the URL, so a filtered list can be shared and Back works. */
type Filters = { tag: string; status: string; view: string; q: string };
const NONE: Filters = { tag: "", status: "", view: "", q: "" };
const STATUSES = ["progress", "complete", "writeup"] as const;

function readUrl(): Filters {
  const params = new URLSearchParams(location.search);
  const get = (key: keyof Filters) => params.get(key) ?? "";
  return { tag: get("tag"), status: get("status"), view: get("view"), q: get("q") };
}

function writeUrl(filters: Filters, replace: boolean) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(filters))
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  url.hash = "projects";
  if (replace) history.replaceState(null, "", url);
  else history.pushState(null, "", url);
}

function matches(p: ProjectSummary, { tag, status, q }: Filters) {
  const text = [p.title, p.summary, ...p.tags.map((t) => t.name), p.code, p.date]
    .join(" ")
    .toLowerCase();
  return (
    (!tag || p.tags.some((t) => t.id === tag)) &&
    (!status || p.status === status) &&
    q
      .toLowerCase()
      .split(/\s+/)
      .every((term) => text.includes(term))
  );
}

export default function ProjectExplorer({ projects }: { projects: ProjectSummary[] }) {
  const [filters, setFilters] = useState(NONE);
  useEffect(() => {
    const sync = () => setFilters(readUrl());
    sync();
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, []);
  function update(change: Partial<Filters>, replace = false) {
    const next = { ...filters, ...change };
    setFilters(next);
    writeUrl(next, replace);
  }
  const { tag, status, q } = filters;
  const index = filters.view === "index";
  const disciplines = useMemo(() => {
    const tags = projects.flatMap((p) => p.disciplines);
    const unique = [...new Map(tags.map((t) => [t.id, t])).values()];
    return unique.sort((a, b) => a.name.localeCompare(b.name));
  }, [projects]);
  // An older link may filter by a tag that is no longer offered as a button.
  const otherTag =
    !disciplines.some((t) => t.id === tag) &&
    projects.flatMap((p) => p.tags).find((t) => t.id === tag);
  const visible = projects.filter((p) => matches(p, filters));
  const count = (n: number) => String(n).padStart(2, "0");
  return (
    <section id="projects" className="projects wrap" aria-labelledby="projects-title">
      <div className="toolbar">
        <div className="toolbar-title">
          <h2 id="projects-title">Projects</h2>
          <span className="count" role="status">
            {count(visible.length)} / {count(projects.length)}
          </span>
        </div>
        <div className="filters" role="group" aria-label="Filter by discipline">
          <button type="button" aria-pressed={!tag} onClick={() => update({ tag: "" })}>
            All
          </button>
          {disciplines.map((t) => (
            <button
              type="button"
              key={t.id}
              aria-pressed={tag === t.id}
              onClick={() => update({ tag: tag === t.id ? "" : t.id })}
            >
              {t.name}
            </button>
          ))}
          {otherTag && (
            <button type="button" aria-pressed onClick={() => update({ tag: "" })}>
              {otherTag.name} ×
            </button>
          )}
        </div>
        <div className="toolbar-tools">
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => update({ status: e.target.value })}
          >
            <option value="">Any status</option>
            {STATUSES.map((id) => (
              <option key={id} value={id}>
                {PROJECT_STATUS_LABELS[id]}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Filter projects"
            placeholder="Filter…"
            value={q}
            onChange={(e) => update({ q: e.target.value }, true)}
          />
          <div className="view-toggle" role="group" aria-label="Layout">
            <button type="button" aria-pressed={!index} onClick={() => update({ view: "" })}>
              Gallery
            </button>
            <button type="button" aria-pressed={index} onClick={() => update({ view: "index" })}>
              Index
            </button>
          </div>
        </div>
      </div>

      {!visible.length && (
        <p className="empty">
          No projects match these filters.{" "}
          <button
            type="button"
            className="text-button"
            onClick={() => update({ tag: "", status: "", q: "" })}
          >
            Clear filters
          </button>
        </p>
      )}
      {index ? <Index projects={visible} /> : <Gallery projects={visible} all={projects} />}
    </section>
  );
}
