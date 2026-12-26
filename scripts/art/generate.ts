// Draws ASCII art for published projects that have none, at release time.
// Results are kept in $DATA_DIR/ascii-art. Without an API key or on any failure the site
// uses its procedural title plate, so a release never waits on this.
//
// Usage: tsx scripts/art/generate.ts [articles.json] [--dry-run]
//        tsx scripts/art/generate.ts [articles.json] --slug <slug> [--out <file>]
//   articles.json defaults to the current release.
//   --slug redraws one project even when it has art; --out writes it elsewhere to compare.
// The key is read from OPENAI_API_KEY_FILE (default /run/secrets/openai_api_key).
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { site } from "../../site/config";
import { dataDir } from "../../lib/env";
import { currentRelease } from "../../lib/releases";
import { assessArt, validateArt, type ArtFile } from "../../shared/ascii-art";
import type { Article } from "../../shared/content";
import { examples, prompt, reviewedDir, schema, text } from "./brief";
import { styleProblems, toArt, type Answer } from "./checks";

const MODEL = process.env.PB_ART_MODEL || "gpt-6.2-astra";
const SOURCE: ArtFile["source"] = `openai:${MODEL}`;
const MAX_NEW = Number(process.env.PB_ART_MAX_NEW || 3);
const RETRY_AFTER_MS = 24 * 3600 * 1000;
const cacheDir = path.join(dataDir, "ascii-art");
const keyFile = process.env.OPENAI_API_KEY_FILE || "/run/secrets/openai_api_key";

async function callModel(key: string, input: string) {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(420_000),
    body: JSON.stringify({
      model: MODEL,
      input,
      max_output_tokens: 100000,
      text: { format: { type: "json_schema", name: "ascii_artwork", schema, strict: true } },
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(
      `OpenAI ${res.status}: ${String(body?.error?.code ?? body?.error?.message ?? "request failed").slice(0, 160)}`,
    );
  const out = (body.output ?? [])
    .flatMap((o: { type: string; content?: { type: string; text?: string }[] }) =>
      o.type === "message" ? (o.content ?? []) : [],
    )
    .find((c: { type: string }) => c.type === "output_text")?.text;
  if (!out)
    throw new Error(
      `OpenAI response contained no text output (status ${String(body?.status ?? "?")})`,
    );
  return { parsed: JSON.parse(out) as Answer, usage: body.usage };
}

async function generate(p: Article, key: string, refs: string[]): Promise<ArtFile> {
  const source = [p.title, p.summary, ...(p.tags ?? []).map((t) => t.name), text(p.blocks)].join(
    " ",
  );
  const check = (art: ArtFile) => [
    ...validateArt(art),
    ...assessArt(art),
    ...styleProblems(art, source),
  ];
  const base = prompt(p, refs);
  const first = await callModel(key, base);
  let art = toArt(p.slug, first.parsed, SOURCE);
  let problems = check(art);
  console.log(
    `  draft: ${art.frames.length} frames, ${problems.length} problem(s), tokens ${first.usage?.total_tokens ?? "?"}`,
  );
  if (problems.length) {
    console.log(`  problems: ${problems.join("; ")}`);
    const repair = `${base}\n\nYOUR PREVIOUS ATTEMPT HAD THESE PROBLEMS:\n- ${problems.join("\n- ")}\n\nPrevious concept: ${art.concept}\nPrevious first frame (base plus patches):\n${art.frames[0] ?? ""}\n\nProduce a corrected, improved version that fixes every problem.`;
    const second = await callModel(key, repair);
    art = toArt(p.slug, second.parsed, SOURCE);
    problems = check(art);
    console.log(
      `  repair: ${art.frames.length} frames, ${problems.length} problem(s), tokens ${second.usage?.total_tokens ?? "?"}`,
    );
  }
  if (problems.length) throw new Error(`Rejected after repair: ${problems.join("; ")}`);
  return art;
}

const argv = process.argv.slice(2);
const flag = (name: string) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};

const sourceFile = argv[0]?.startsWith("--") ? undefined : argv[0];
const dry = argv.includes("--dry-run");
const only = flag("--slug");
const outFile = flag("--out");
const articles: Article[] = JSON.parse(
  await readFile(sourceFile ?? path.join((await currentRelease()).dir, "articles.json"), "utf8"),
);
await mkdir(cacheDir, { recursive: true });
const pending: Article[] = [];
for (const p of articles) {
  if (site.pages.includes(p.slug) || !/^[a-z0-9][a-z0-9-]{0,159}$/.test(p.slug)) continue;
  if (only) {
    if (p.slug === only) pending.push(p);
    continue;
  }
  if (
    existsSync(path.join(reviewedDir, `${p.slug}.json`)) ||
    existsSync(path.join(cacheDir, `${p.slug}.json`))
  )
    continue;
  const failed = path.join(cacheDir, `${p.slug}.failed`);
  if (existsSync(failed) && Date.now() - (await stat(failed)).mtimeMs < RETRY_AFTER_MS) continue;
  pending.push(p);
}
if (only && !pending.length) throw new Error(`No published project with slug ${only}`);
console.log(
  `ASCII art: ${pending.length} project(s) need artwork${pending.length > MAX_NEW ? ` (limit ${MAX_NEW} per run)` : ""}.`,
);
if (!pending.length || dry) process.exit(0);
let key = "";
try {
  key = (await readFile(keyFile, "utf8")).trim();
} catch {
  console.log("ASCII art: no API key available; projects use the procedural fallback.");
  process.exit(0);
}
for (const p of pending.slice(0, MAX_NEW)) {
  console.log(`ASCII art: generating ${p.slug} with ${MODEL}`);
  try {
    const art = await generate(p, key, await examples(p.slug));
    const file = outFile ? path.resolve(outFile) : path.join(cacheDir, `${p.slug}.json`);
    await writeFile(file + ".tmp", JSON.stringify(art) + "\n", { mode: 0o644 });
    await rename(file + ".tmp", file);
    console.log(`ASCII art: saved ${outFile ? file : path.relative(dataDir, file)}`);
  } catch (e) {
    console.log(
      `ASCII art: ${p.slug} failed (${(e as Error).message}); using the procedural fallback.`,
    );
    if (!only)
      await writeFile(path.join(cacheDir, `${p.slug}.failed`), new Date().toISOString() + "\n");
  }
}
