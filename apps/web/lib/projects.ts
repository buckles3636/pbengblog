import { site } from "../../../site/config";
import {
  articleStatus,
  blockText,
  figureNumbers,
  headings,
  isLegacyStatusTag,
  PROJECT_STATUS_LABELS,
  safeUrl,
  type ProjectStatus,
  type Tag,
} from "../../../shared/content";
import { isPage, posts, projects } from "../content";
import { artFor, type Art } from "./art";
import { thumbnail } from "./images";

/** Technical identifier from the entry date, such as ENG/26-03. */
export function projectCode(entryDate?: string) {
  const [year, month] = entryDate?.split("-") ?? [];
  return `${site.id.toUpperCase()}/${year ? [year.slice(2), month].filter(Boolean).join("-") : "--"}`;
}

export function dateLabel(value?: string) {
  if (!value) return "Undated";
  if (value.length === 4) return value;
  const date = new Date(`${value.length === 7 ? `${value}-01` : value}T00:00:00Z`);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: value.length === 10 ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

export type ProjectSummary = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  thumb?: string;
  entryDate?: string;
  date: string;
  code: string;
  status: ProjectStatus;
  statusLabel: string;
  disciplines: Tag[];
  tags: Tag[];
  figures: number;
  minutes: number;
  /** Left out when the site shows the cover photo instead. */
  art?: Art;
};

function summarize(p: (typeof posts)[number]): ProjectSummary {
  const status = articleStatus(p);
  const cover = safeUrl(p.cover, true);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    thumb: thumbnail(cover),
    entryDate: p.entryDate,
    date: dateLabel(p.entryDate),
    code: projectCode(p.entryDate),
    status,
    statusLabel: PROJECT_STATUS_LABELS[status],
    disciplines: p.tags.filter((t) => !isLegacyStatusTag(t.name)),
    tags: p.tags,
    figures: figureNumbers(p.blocks).size,
    minutes: Math.max(1, Math.round(blockText(p.blocks).split(" ").length / 220)),
    art: site.cards === "photo" && cover ? undefined : artFor(p.slug, p.title),
  };
}

export const projectSummaries = projects.map(summarize);
export const findPost = (slug: string) => posts.find((p) => p.slug === slug);

export function searchIndex() {
  return posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    summary: p.summary,
    kind: isPage(p.slug) ? "Page" : "Project",
    tags: p.tags.map((t) => t.name),
    headings: headings(p.blocks).map(({ id, title }) => ({ id, title })),
    text: blockText(p.blocks).slice(0, 40000),
  }));
}

export type SearchEntry = ReturnType<typeof searchIndex>[number];
