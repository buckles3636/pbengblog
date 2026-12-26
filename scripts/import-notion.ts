// Imports the public pages of a Notion website as drafts; see docs/MIGRATION.md.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { db } from "../lib/db";
import { dataDir } from "../lib/env";
import { createPost } from "../lib/posts";
import { createTag } from "../lib/tags";
import { draftSchema } from "../shared/article-schema";
import { fetchPage, walkPage } from "./notion/client";
import { convertPage, plain } from "./notion/convert";
import { importImage } from "./notion/images";
import { readHomepage, routesOf, type SourcePage } from "./notion/inventory";

const { values: options } = parseArgs({
  options: {
    site: { type: "string" },
    apply: { type: "boolean", default: false },
    limit: { type: "string", default: "100" },
  },
});
if (!options.site)
  throw new Error(
    "Usage: npm run import:notion -- --site https://your-site.example [--apply] [--limit 1]",
  );
const site = new URL(options.site);
if (!["https:", "http:"].includes(site.protocol)) throw new Error("Expected website URL");

const dir = path.join(dataDir, "migrations", site.hostname);
const writeJson = (name: string, value: unknown) =>
  writeFile(path.join(dir, name), JSON.stringify(value, null, 2), { mode: 0o600 });

/** Images that cannot be stored become warnings; the converter leaves a visible note. */
async function importImages(page: SourcePage, records: Awaited<ReturnType<typeof fetchPage>>) {
  const warnings: string[] = [];
  const media = new Map<string, string>();
  for (const block of walkPage(page.id, records).blocks.filter((b) => b.type === "image")) {
    try {
      const url = plain(block.properties?.source) || block.format?.display_source;
      if (!url) throw new Error("Missing source URL");
      media.set(block.id, await importImage(block.id, url, dir));
    } catch (e) {
      warnings.push(`Image ${block.id}: ${(e as Error).message}`);
    }
  }
  let cover = "";
  const coverUrl = records[page.id].format?.page_cover;
  if (coverUrl)
    try {
      cover = await importImage(page.id, coverUrl, dir);
    } catch (e) {
      warnings.push(`Cover: ${(e as Error).message}`);
    }
  return { media, cover, warnings };
}

async function importPage(page: SourcePage, routes: Map<string, string>) {
  const records = await fetchPage(page.id, dir);
  const { media, cover, warnings } = await importImages(page, records);
  const converted = convertPage(page.id, records, routes, media);
  warnings.push(...converted.warnings);
  const draft = draftSchema.parse({
    title: page.title,
    slug: page.slug,
    summary: page.summary.slice(0, 1000),
    category: page.category.slice(0, 100),
    tags: await Promise.all(page.tags.map(createTag)),
    cover,
    blocks: converted.blocks,
  });
  const post = await createPost(draft, page.id);
  await db().query(
    "INSERT INTO imports (source_id,post_id,source_url,warnings) VALUES ($1,$2,$3,$4)",
    [page.id, post.id, `${site.origin}/${page.slug}`, JSON.stringify(warnings)],
  );
  const blocks = converted.sourceBlocks;
  console.log(
    `  Draft saved: ${blocks} source blocks, ${media.size} images, ${warnings.length} review notes`,
  );
  return { status: "imported-draft", postId: post.id, blocks, images: media.size, warnings };
}

async function importAll(pages: SourcePage[], routes: Map<string, string>) {
  const report: any[] = [];
  const previous: any[] = await readFile(path.join(dir, "report.json"), "utf8")
    .then(JSON.parse)
    .catch(() => []);
  for (const page of pages) {
    const known = await db().query("SELECT id FROM posts WHERE notion_id=$1", [page.id]);
    if (known.rowCount) {
      console.log(`Already imported: ${page.title}`);
      const earlier = previous.find((p) => p.id === page.id && p.status === "imported-draft");
      report.push(earlier ?? { ...page, status: "skipped-existing" });
      continue;
    }
    console.log(`Importing ${page.title}`);
    try {
      report.push({ ...page, ...(await importPage(page, routes)) });
    } catch (e) {
      const error = (e as Error).message;
      report.push({ ...page, status: "failed", error });
      console.error(`  Failed: ${error}`);
      process.exitCode = 1;
    }
    await writeJson("report.json", report);
  }
}

await mkdir(dir, { recursive: true, mode: 0o700 });
const html = await (await fetch(site, { signal: AbortSignal.timeout(30000) })).text();
const { source, pages } = readHomepage(html);
await writeJson("homepage-source.json", source);
await writeJson("inventory.json", pages);
const linked = pages.filter((page) => page.public && page.slug);
const hidden = pages.filter((page) => !page.public).length;
console.log(`Found ${linked.length} linked public pages; ${hidden} non-public records excluded.`);

if (!options.apply)
  console.log(`Inventory saved to ${dir}. Add --apply to import public pages as drafts.`);
else {
  await importAll(linked.slice(0, Number(options.limit)), routesOf(linked)).finally(() =>
    db().end(),
  );
  console.log(
    `Migration report: ${path.join(dir, "report.json")}. All imports remain unpublished drafts.`,
  );
}
