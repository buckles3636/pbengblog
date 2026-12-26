import fs from "node:fs";
import path from "node:path";
import { site } from "../../site/config";
import preview from "../../site/content/articles.json";
import metadata from "../../site/content/metadata.json";
import type { Activity } from "../../lib/activity";
import type { Article } from "../../shared/content";
import type { SiteLink } from "../../shared/site";

const readJson = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));

/** A release snapshot when building one; otherwise the preview articles in site/content. */
const snapshot = process.env.CONTENT_SNAPSHOT;
const source: Article[] = snapshot ? readJson(snapshot) : (preview as Article[]);

/** Last edit of imported posts in the system they came from, by slug. */
const imported = metadata as Record<string, { sourceEdited?: number }>;
const importedAt = (slug: string) => {
  const edited = imported[slug]?.sourceEdited;
  return edited ? new Date(edited).toISOString() : undefined;
};

/** Written next to the snapshot by lib/export.ts. */
const activityFile = snapshot && path.join(path.dirname(snapshot), "activity.json");
const activity: Activity =
  activityFile && fs.existsSync(activityFile) ? readJson(activityFile) : {};

export const posts = source.map((post) => ({
  ...post,
  updatedAt: importedAt(post.slug) ?? post.updatedAt,
  tags: post.tags ?? [],
}));

export const isPage = (slug: string) => site.pages.includes(slug);
/** Leaves out links to pages that are not published yet. */
export const liveLinks = (links: SiteLink[]) =>
  links.filter(({ href }) => {
    const slug = href.slice(1);
    return !isPage(slug) || posts.some((post) => post.slug === slug);
  });
export const projects = posts
  .filter((p) => !isPage(p.slug))
  .sort((a, b) => site.order.indexOf(a.slug) - site.order.indexOf(b.slug));

/**
 * When a project was last added or completed. Ordinary edits do not count, except in the
 * preview, which has no other dates.
 */
export function lastActivity(
  items: { id: string; slug: string; updatedAt: string }[],
): string | undefined {
  return items
    .flatMap((p) => [importedAt(p.slug), activity[p.id]?.at, snapshot ? undefined : p.updatedAt])
    .filter((at) => at !== undefined)
    .sort()
    .at(-1);
}
