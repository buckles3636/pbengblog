import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { draftSchema } from "../shared/article-schema";
import type { Article } from "../shared/content";
import { computeActivity } from "./activity";
import { db } from "./db";
import { dataDir } from "./env";
import { listPosts } from "./posts";

/** The articles frozen in a publication job. */
async function frozenArticles(publicationId: string): Promise<Article[]> {
  const job = await db().query(
    "SELECT articles FROM publication_jobs WHERE id=$1 AND state='building'",
    [publicationId],
  );
  if (!job.rows[0]) throw new Error("No building publication job found");
  return job.rows[0].articles;
}

async function drafts(): Promise<Article[]> {
  return (await listPosts()).map(({ published: _, notionId: __, ...article }) => article);
}

/** One statement, so all articles come from the same moment. */
async function publishedArticles(): Promise<Article[]> {
  const { rows } = await db().query(
    "SELECT published FROM posts WHERE published IS NOT NULL ORDER BY updated_at DESC",
  );
  return rows.map((row) => row.published);
}

function validate(articles: Article[]) {
  const slugs = new Set<string>();
  for (const article of articles) {
    draftSchema.parse(article);
    if (slugs.has(article.slug)) throw new Error(`Duplicate URL: ${article.slug}`);
    slugs.add(article.slug);
  }
}

/** Names of all /media files that a value refers to. */
function mediaIn(value: unknown): string[] {
  if (typeof value === "string") return value.startsWith("/media/") ? [value.slice(7)] : [];
  return value && typeof value === "object" ? Object.values(value).flatMap(mediaIn) : [];
}

/** Copies the files after comparing each with the hash stored at upload. Returns the hashes. */
async function copyMedia(names: Set<string>, target: string) {
  const checksums: Record<string, string> = {};
  for (const name of names) {
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp|gif|mp4)$/.test(name))
      throw new Error(`Invalid media filename: ${name}`);
    const source = path.join(dataDir, "uploads", name);
    const hash = createHash("sha256")
      .update(await readFile(source))
      .digest("hex");
    const { rows } = await db().query("SELECT sha256 FROM media WHERE filename=$1", [name]);
    if (rows[0]?.sha256 !== hash) throw new Error(`Media integrity check failed: ${name}`);
    await copyFile(source, path.join(target, name));
    checksums[name] = hash;
  }
  return checksums;
}

/** Writes a release folder, then makes it current. A failure leaves the previous one current. */
export async function exportSnapshot(preview = false, publicationId?: string) {
  if (preview && publicationId) throw new Error("Publication jobs cannot export drafts");
  const articles = publicationId
    ? await frozenArticles(publicationId)
    : await (preview ? drafts() : publishedArticles());
  validate(articles);

  const createdAt = new Date().toISOString();
  const id = `${createdAt.replace(/[:.]/g, "-")}-${randomUUID().slice(0, 8)}`;
  const releases = path.join(dataDir, "releases");
  const dir = path.join(releases, id);
  await mkdir(path.join(dir, "media"), { recursive: true, mode: 0o700 });
  const media = await copyMedia(new Set(mediaIn(articles)), path.join(dir, "media"));
  const ids = articles.map((article) => article.id);
  const writeJson = (name: string, value: unknown) =>
    writeFile(path.join(dir, name), JSON.stringify(value, null, 2) + "\n");
  await writeJson("articles.json", articles);
  await writeJson("activity.json", preview ? {} : await computeActivity(ids, publicationId));
  await writeJson("manifest.json", {
    id,
    preview,
    publicationId,
    createdAt,
    articles: articles.length,
    media,
  });

  const pointer = path.join(releases, preview ? "preview-current.json" : "current.json");
  const temporary = `${pointer}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify({ id }) + "\n");
  await rename(temporary, pointer);
  return { id, dir, articles: articles.length, images: Object.keys(media).length };
}
